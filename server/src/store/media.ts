import { listDesigns, usesDesignAsset, replaceDesignAssets } from './designs.ts'
import fs from 'node:fs'
import { storeVariant } from '../media/persistence.ts'
import path from 'node:path'
import { type Media, type MediaSource, type MediaVariant, type Picture, slidePictureIds } from '@punters/shared'
import { mediaDir } from '../config.ts'
import type { Db, Row } from '../db.ts'
import { UserError, notFound } from '../errors.ts'
import { listItems } from './menu.ts'
import { listSlides } from './screens.ts'
import { getVenue, parse } from './venue.ts'

const toMedia = (row: Row): Media => ({
  id: String(row.id),
  kind: row.kind === 'video' ? 'video' : 'image',
  name: String(row.name),
  width: Number(row.width),
  height: Number(row.height),
  bytes: Number(row.bytes),
  durationSec: row.duration_sec === null ? null : Number(row.duration_sec),
  source: row.source as MediaSource,
  parentId: row.parent_id === null ? null : String(row.parent_id),
  color: row.color === null ? null : String(row.color),
  variants: parse<MediaVariant[]>(row.variants, []),
  createdAt: Number(row.created_at),
})

export const listMedia = (db: Db, venueId: string): Media[] =>
  db.all('SELECT * FROM media WHERE venue_id = ? ORDER BY created_at DESC, id', venueId).map(toMedia)

export function getMedia(db: Db, venueId: string, mediaId: string): Media {
  const row = db.get('SELECT * FROM media WHERE id = ? AND venue_id = ?', mediaId, venueId)
  if (!row) throw notFound('picture')
  return toMedia(row)
}

export function insertMedia(db: Db, venueId: string, media: Media, meta: Record<string, unknown> = {}): Media {
  db.tx(() => {
    db.run(
      `INSERT INTO media (id, venue_id, kind, name, width, height, bytes, duration_sec, source, parent_id, color, meta, variants, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      media.id,
      venueId,
      media.kind,
      media.name,
      media.width,
      media.height,
      media.bytes,
      media.durationSec,
      media.source,
      media.parentId,
      media.color,
      JSON.stringify(meta),
      JSON.stringify(media.variants),
      media.createdAt,
    )
    for (const variant of media.variants) storeVariant(db, venueId, media.id, variant)
  })
  return media
}

export function renameMedia(db: Db, venueId: string, mediaId: string, name: string): Media {
  getMedia(db, venueId, mediaId)
  db.run('UPDATE media SET name = ? WHERE id = ?', name.trim().slice(0, 120) || 'Untitled', mediaId)
  return getMedia(db, venueId, mediaId)
}

export const mediaFolder = (venueId: string, mediaId: string) => path.join(mediaDir(), venueId, mediaId)

/** Path on disk of one stored version of a picture. */
export function variantPath(venueId: string, media: Media, label: MediaVariant['label']): string | null {
  const variant = media.variants.find((v) => v.label === label)
  return variant ? path.join(mediaFolder(venueId, media.id), path.basename(variant.url)) : null
}

/** Human-readable places a picture is used, so deleting it is never a surprise. */
export function mediaUsage(db: Db, venueId: string, mediaId: string): string[] {
  const used: string[] = []
  for (const item of listItems(db, venueId)) {
    if (item.imageId === mediaId) used.push(`Photo of ${item.name}`)
    if (item.badgeId === mediaId) used.push(`Badge for ${item.name}`)
  }
  const look = getVenue(db, venueId).look
  if (look.logoId === mediaId) used.push('Your logo')
  if (look.backgroundId === mediaId) used.push('Your background')
  const slides = listSlides(db, venueId).filter((s) => slidePictureIds(s).includes(mediaId))
  if (slides.length > 0) used.push(slides.length === 1 ? 'A slide' : `${slides.length} slides`)
  for (const design of listDesigns(db, venueId)) {
    if (design.id === mediaId || usesDesignAsset(design, mediaId)) used.push(`Saved design: ${design.name}`)
  }
  return used
}

/** Removes the picture and clears every reference to it. */
export function deleteMedia(db: Db, venueId: string, mediaId: string): void {
  getMedia(db, venueId, mediaId)
  db.tx(() => {
    db.run('UPDATE item SET image_id = NULL WHERE image_id = ? AND venue_id = ?', mediaId, venueId)
    const venue = getVenue(db, venueId)
    const look = { ...venue.look }
    if (look.logoId === mediaId) look.logoId = null
    if (look.backgroundId === mediaId) look.backgroundId = null
    db.run('UPDATE venue SET look = ? WHERE id = ?', JSON.stringify(look), venueId)
    for (const slide of listSlides(db, venueId)) {
      if (!slidePictureIds(slide).includes(mediaId)) continue
      const pictures = (slide.config.pictures as Picture[]).map((p) => (p.id === mediaId ? { ...p, id: null } : p))
      db.run('UPDATE slide SET config = ? WHERE id = ?', JSON.stringify({ ...slide.config, pictures }), slide.id)
    }
    replaceDesignAssets(db, venueId, mediaId, null)
    db.run('DELETE FROM media WHERE id = ? AND venue_id = ?', mediaId, venueId)
  })
  fs.rmSync(mediaFolder(venueId, mediaId), { recursive: true, force: true })
}

/** Points everything that used one picture at another: item photos, the logo, the background and slides. */
export function replaceUses(db: Db, venueId: string, fromId: string, toId: string): number {
  getMedia(db, venueId, fromId)
  const replacement = getMedia(db, venueId, toId)
  let changed = 0
  db.tx(() => {
    const badges = listItems(db, venueId).filter((item) => item.badgeId === fromId)
    if (badges.length && replacement.kind !== 'image') throw new UserError('A beer badge needs a picture.')
    changed += badges.length
    db.run('UPDATE item SET badge_id = ? WHERE badge_id = ? AND venue_id = ?', toId, fromId, venueId)
    changed += listItems(db, venueId).filter((i) => i.imageId === fromId).length
    db.run('UPDATE item SET image_id = ? WHERE image_id = ? AND venue_id = ?', toId, fromId, venueId)
    const look = { ...getVenue(db, venueId).look }
    if (look.logoId === fromId) [look.logoId, changed] = [toId, changed + 1]
    if (look.backgroundId === fromId) [look.backgroundId, changed] = [toId, changed + 1]
    db.run('UPDATE venue SET look = ? WHERE id = ?', JSON.stringify(look), venueId)
    for (const slide of listSlides(db, venueId)) {
      if (!slidePictureIds(slide).includes(fromId)) continue
      const pictures = (slide.config.pictures as Picture[]).map((p) => (p.id === fromId ? { ...p, id: toId } : p))
      db.run('UPDATE slide SET config = ? WHERE id = ?', JSON.stringify({ ...slide.config, pictures }), slide.id)
      changed += 1
    }
    changed += replaceDesignAssets(db, venueId, fromId, toId)
  })
  return changed
}
