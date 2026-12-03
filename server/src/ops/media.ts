import { BACKGROUND_STYLES, resolveLook } from '@punters/shared'
import { z } from 'zod'
import { fetchImage } from '../ai/references.ts'
import { UserError } from '../errors.ts'
import { drawBackground } from '../media/effects.ts'
import { editImage, ingestImage } from '../media/pipeline.ts'
import { deleteMedia, getMedia, mediaUsage, renameMedia, replaceUses, variantPath } from '../store/media.ts'
import { getVenue, updateVenue } from '../store/venue.ts'
import { defineOp } from './registry.ts'

defineOp({
  name: 'media.rename',
  summary: 'Renames a picture or video in the library.',
  input: z.object({ id: z.string(), name: z.string().min(1).max(120) }),
  run: ({ app, venueId }, { id, name }) => renameMedia(app.db, venueId, id, name),
})

defineOp({
  name: 'media.usage',
  summary: 'Lists where a picture is used: item photos, the logo, the background, slides.',
  input: z.object({ id: z.string() }),
  readOnly: true,
  run: ({ app, venueId }, { id }) => ({ usedIn: mediaUsage(app.db, venueId, id) }),
})

defineOp({
  name: 'media.replace_uses',
  summary:
    'Uses one picture everywhere another is used: item photos, the logo, the background and slides. For putting a cropped or improved copy in place of its original. Both pictures stay in the library.',
  input: z.object({ fromId: z.string(), toId: z.string() }),
  run: ({ app, venueId }, { fromId, toId }) => ({ replaced: replaceUses(app.db, venueId, fromId, toId) }),
})

defineOp({
  name: 'media.delete',
  summary: 'Deletes a picture or video. Anything that used it is left without a picture; check media.usage first.',
  input: z.object({ id: z.string() }),
  run: ({ app, venueId }, { id }) => deleteMedia(app.db, venueId, id),
})

defineOp({
  name: 'media.edit',
  summary:
    'Crops, turns or shrinks a picture and saves the result as a new picture; the original stays. crop is {x, y, w, h} as fractions 0-1 of the picture. turns is quarter turns clockwise. maxSide caps the longest side in pixels.',
  input: z.object({
    id: z.string(),
    crop: z.object({ x: z.number().min(0).max(1), y: z.number().min(0).max(1), w: z.number().min(0.01).max(1), h: z.number().min(0.01).max(1) }).optional(),
    turns: z.number().int().min(0).max(3).optional(),
    maxSide: z.number().int().min(64).max(8000).optional(),
    name: z.string().max(120).optional(),
  }),
  run: async ({ app, venueId }, { id, name, ...edit }) => {
    const media = getMedia(app.db, venueId, id)
    if (media.kind !== 'image') throw new UserError('Only pictures can be cropped or resized.')
    const source = variantPath(venueId, media, 'orig')
    if (!source) throw new UserError('The original of that picture is missing.')
    const bytes = await editImage(source, edit)
    return ingestImage(app.db, venueId, bytes, { name: name || `${media.name} (edited)`, source: 'edit', parentId: media.id, meta: edit })
  },
})

defineOp({
  name: 'media.import_url',
  summary: 'Adds a picture to the library from a public web address (JPG, PNG or WebP, up to 8 MB).',
  input: z.object({ url: z.string().url(), name: z.string().max(120).optional() }),
  run: async ({ app, venueId }, { url, name }) => {
    const image = await fetchImage(url)
    if (!image) throw new UserError('That address did not give us a picture we can use.')
    return ingestImage(app.db, venueId, image.data, { name: name || new URL(url).pathname.split('/').pop() || 'Imported picture' })
  },
})

defineOp({
  name: 'media.upload',
  summary: 'Adds a picture to the library from base64 data (up to about 8 MB). People upload through the admin page instead.',
  input: z.object({ name: z.string().min(1).max(120), base64: z.string().min(8).max(12_000_000) }),
  run: ({ app, venueId }, { name, base64 }) => ingestImage(app.db, venueId, Buffer.from(base64, 'base64'), { name }),
})

defineOp({
  name: 'media.draw_background',
  summary:
    'Draws one of the built-in backgrounds in a colour (the venue accent by default) and adds it to the library. Styles: glow, spotlight, grain, stripes, dots, waves, boards, tiles. With use true it also becomes the venue background.',
  input: z.object({
    style: z.enum(BACKGROUND_STYLES.map((s) => s.id) as [string, ...string[]]),
    color: z.string().regex(/^#[0-9a-fA-F]{6}$/).optional(),
    tone: z.enum(['dark', 'light']).optional(),
    use: z.boolean().optional(),
  }),
  run: async ({ app, venueId }, { style, color, tone, use }) => {
    const venue = getVenue(app.db, venueId)
    const look = resolveLook(venue.look)
    const info = BACKGROUND_STYLES.find((s) => s.id === style)!
    const bytes = await drawBackground(info.id, color ?? look.accent, tone ?? (look.dark ? 'dark' : 'light'))
    const media = await ingestImage(app.db, venueId, bytes, { name: `${info.name} background`, source: 'generate', meta: { for: 'background', style } })
    if (use) updateVenue(app.db, venueId, { look: { ...venue.look, backgroundId: media.id } })
    return media
  },
})
