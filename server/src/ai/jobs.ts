/**
 * Slow picture work runs as a job: the request returns at once, the admin
 * shows progress where the work was started, and the result arrives as a new
 * picture in the library. The original is never overwritten.
 */
import type { Job, Media } from '@punters/shared'
import { SECTION_KIND_INFO, resolveLook } from '@punters/shared'
import sharp from 'sharp'
import type { App } from '../context.ts'
import type { Row } from '../db.ts'
import { UserError } from '../errors.ts'
import { id } from '../ids.ts'
import { enhanceLocal, reformatFill } from '../media/effects.ts'
import { ingestImage } from '../media/pipeline.ts'
import { getMedia, variantPath } from '../store/media.ts'
import { getItem, getSection, updateItem } from '../store/menu.ts'
import { getVenue } from '../store/venue.ts'
import { type Shape, aiKeys, imageProvider } from './images.ts'
import { FUN_STYLES, backgroundPrompt, enhancePrompt, funPrompt, itemPhotoPrompt, reformatPrompt } from './prompts.ts'
import { referenceImages } from './references.ts'
import { type Research, researchItem } from './research.ts'

const toJob = (row: Row): Job => ({
  id: String(row.id),
  type: row.type as Job['type'],
  status: row.status as Job['status'],
  mediaId: row.media_id === null ? null : String(row.media_id),
  itemId: row.item_id === null ? null : String(row.item_id),
  resultMediaId: row.result_media_id === null ? null : String(row.result_media_id),
  error: row.error === null ? null : String(row.error),
  createdAt: Number(row.created_at),
})

/** Running jobs, plus finished ones from the last ten minutes so results can be shown. */
export function listJobs(app: App, venueId: string): Job[] {
  const recent = Date.now() - 10 * 60 * 1000
  return app.db
    .all("SELECT * FROM job WHERE venue_id = ? AND (status = 'running' OR created_at > ?) ORDER BY created_at DESC", venueId, recent)
    .map(toJob)
}

/** A server restart loses in-flight work; say so rather than spin forever. */
export function failInterruptedJobs(app: App): void {
  app.db.run("UPDATE job SET status = 'failed', error = 'Interrupted by a restart. Start it again.' WHERE status = 'running'")
}

function start(
  app: App,
  venueId: string,
  type: Job['type'],
  refs: { mediaId?: string; itemId?: string },
  work: () => Promise<Media>,
): Job {
  const jobId = id('jb')
  app.db.run(
    "INSERT INTO job (id, venue_id, type, status, media_id, item_id, created_at) VALUES (?, ?, ?, 'running', ?, ?, ?)",
    jobId,
    venueId,
    type,
    refs.mediaId ?? null,
    refs.itemId ?? null,
    Date.now(),
  )
  void work()
    .then((media) => app.db.run("UPDATE job SET status = 'done', result_media_id = ? WHERE id = ?", media.id, jobId))
    .catch((error: unknown) => {
      const message = error instanceof UserError ? error.message : 'Something went wrong making the picture. Try again.'
      if (!(error instanceof UserError)) console.error(error)
      app.db.run("UPDATE job SET status = 'failed', error = ? WHERE id = ?", message, jobId)
    })
    .finally(() => app.hub.changed(venueId))
  app.hub.changed(venueId)
  return toJob(app.db.get('SELECT * FROM job WHERE id = ?', jobId)!)
}

const shapeOf = (width: number, height: number): Shape => (width > height * 1.15 ? 'landscape' : height > width * 1.15 ? 'portrait' : 'square')

/** The stored picture as a PNG small enough to send to a model. */
async function forModel(app: App, venueId: string, media: Media): Promise<{ data: Buffer; mime: string }> {
  if (media.kind !== 'image') throw new UserError('That only works on pictures, not videos.')
  const file = variantPath(venueId, media, 'orig')
  if (!file) throw new UserError('The original of that picture is missing.')
  const data = await sharp(file).rotate().resize({ width: 2048, height: 2048, fit: 'inside', withoutEnlargement: true }).png().toBuffer()
  return { data, mime: 'image/png' }
}

export function enhance(app: App, venueId: string, mediaId: string, strength: number): Job {
  const media = getMedia(app.db, venueId, mediaId)
  if (media.kind !== 'image') throw new UserError('That only works on pictures, not videos.')
  const provider = imageProvider(app.db)
  return start(app, venueId, 'enhance', { mediaId }, async () => {
    const file = variantPath(venueId, media, 'orig')!
    const result = provider
      ? await provider.make({
          prompt: enhancePrompt(strength),
          shape: shapeOf(media.width, media.height),
          images: [await forModel(app, venueId, media)],
        })
      : await enhanceLocal(file, strength)
    return ingestImage(app.db, venueId, result, {
      name: `${media.name} (enhanced)`,
      source: 'enhance',
      parentId: media.id,
      meta: { strength, by: provider?.name ?? 'local' },
    })
  })
}

export function reformat(app: App, venueId: string, mediaId: string, to: 'portrait' | 'landscape', how: 'rearrange' | 'fill'): Job {
  const media = getMedia(app.db, venueId, mediaId)
  if (media.kind !== 'image') throw new UserError('That only works on pictures, not videos.')
  const provider = imageProvider(app.db)
  if (how === 'rearrange' && !provider) {
    throw new UserError('Rearranging a graphic needs an image AI key. Add one in Settings, or use "Fit with blurred edges".')
  }
  return start(app, venueId, 'reformat', { mediaId }, async () => {
    const result =
      how === 'rearrange' && provider
        ? await provider.make({ prompt: reformatPrompt(to), shape: to, images: [await forModel(app, venueId, media)] })
        : await reformatFill(variantPath(venueId, media, 'orig')!, to)
    return ingestImage(app.db, venueId, result, {
      name: `${media.name} (${to})`,
      source: 'reformat',
      parentId: media.id,
      meta: { to, how, by: how === 'rearrange' ? provider?.name : 'local' },
    })
  })
}

export const RESEARCH_MODEL = process.env.PUNTERS_RESEARCH_MODEL ?? 'claude-opus-5-5'

export async function research(app: App, name: string, kind: string): Promise<Research> {
  const key = aiKeys(app.db).anthropic
  if (!key) throw new UserError('Looking items up needs an Anthropic key. Add one in Settings.')
  return researchItem(key, name, kind, RESEARCH_MODEL)
}

/** Makes an original photo of an item and sets it as the item's picture. */
export function generateItemPhoto(app: App, venueId: string, itemId: string, notes: string): Job {
  const item = getItem(app.db, venueId, itemId)
  const section = getSection(app.db, venueId, item.sectionId)
  const provider = imageProvider(app.db)
  if (!provider) throw new UserError('Generating a picture needs an image AI key. Add one in Settings.')
  return start(app, venueId, 'generate', { itemId }, async () => {
    let found: Research | null = null
    if (aiKeys(app.db).anthropic) {
      try {
        found = await research(app, item.name, SECTION_KIND_INFO[section.kind].label)
      } catch {
        // No research is not fatal: the item's own details still brief the picture.
      }
    }
    const references = found?.known ? await referenceImages(found.sources) : []
    const kind = section.kind === 'tap' ? 'drink' : section.kind
    const picture = await provider.make({
      prompt: itemPhotoPrompt({
        name: item.name,
        appearance: found?.appearance || item.description,
        glass: found?.glass ?? '',
        garnish: found?.garnish ?? '',
        kind,
        notes,
        hasReferences: references.length > 0,
      }),
      shape: 'square',
      images: references,
    })
    const media = await ingestImage(app.db, venueId, picture, {
      name: item.name,
      source: 'generate',
      meta: { for: 'item', itemId, by: provider.name, references: found?.sources ?? [] },
    })
    updateItem(app.db, venueId, itemId, { imageId: media.id })
    return media
  })
}

/** Makes a background from an idea and the venue's own colour and logo. */
export function generateBackground(app: App, venueId: string, idea: string): Job {
  const provider = imageProvider(app.db)
  if (!provider) throw new UserError('Generating a background needs an image AI key. Add one in Settings, or pick a drawn background.')
  const venue = getVenue(app.db, venueId)
  const look = resolveLook(venue.look)
  return start(app, venueId, 'generate', {}, async () => {
    const logo = venue.look.logoId ? await forModel(app, venueId, getMedia(app.db, venueId, venue.look.logoId)) : null
    const picture = await provider.make({
      prompt: backgroundPrompt(idea, look.accent, look.dark ? 'dark' : 'light', logo !== null),
      shape: 'landscape',
      images: logo ? [logo] : [],
    })
    return ingestImage(app.db, venueId, picture, {
      name: idea.slice(0, 60) || 'Background',
      source: 'generate',
      meta: { for: 'background', idea, by: provider.name },
    })
  })
}

/** Restyles a guest's photo for fun. The original stays in the library. */
export function funPhoto(app: App, venueId: string, mediaId: string, style: string, custom: string): Job {
  const media = getMedia(app.db, venueId, mediaId)
  const provider = imageProvider(app.db)
  if (!provider) throw new UserError('Fun photo styles need an image AI key. Add one in Settings. The plain photo can still go up.')
  const name = FUN_STYLES.find((s) => s.id === style)?.name ?? 'Fun'
  return start(app, venueId, 'fun', { mediaId }, async () => {
    const picture = await provider.make({
      prompt: funPrompt(style, custom),
      shape: shapeOf(media.width, media.height),
      images: [await forModel(app, venueId, media)],
    })
    return ingestImage(app.db, venueId, picture, {
      name: `${media.name} (${custom.trim() ? 'fun' : name.toLowerCase()})`,
      source: 'fun',
      parentId: media.id,
      meta: { style, custom, by: provider.name },
    })
  })
}
