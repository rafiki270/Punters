import { type SavedDesign, type Picture, slidePictureIds } from '@punters/shared'
import type { Db } from '../db.ts'

/** The editable preset travels with its original JPG on the same media row. */
export function listDesigns(db: Db, venueId: string): SavedDesign[] {
  return db.all<{ id: string; name: string; meta: string }>(
    "SELECT id, name, meta FROM media WHERE venue_id = ? AND json_extract(meta, '$.for') = 'saved-design' ORDER BY created_at DESC, id",
    venueId,
  ).map(row => ({ ...JSON.parse(row.meta).design, id: row.id, name: row.name }))
}

export function usesDesignAsset(design: SavedDesign, id: string): boolean {
  return design.look.logoId === id || design.look.backgroundId === id || slidePictureIds(design).includes(id)
}

export function replaceDesignAssets(db: Db, venueId: string, from: string, to: string | null): number {
  const affected = listDesigns(db, venueId).filter(d => usesDesignAsset(d, from))
  for (const { id, look, config } of affected) {
    if (look.logoId === from) look.logoId = to
    if (look.backgroundId === from) look.backgroundId = to
    if (Array.isArray(config.pictures)) {
      config.pictures = (config.pictures as Picture[]).map(p => p.id === from ? { ...p, id: to } : p)
    }
    db.run("UPDATE media SET meta = json_set(meta, '$.design.look', json(?), '$.design.config', json(?)) WHERE venue_id = ? AND id = ?",
      JSON.stringify(look), JSON.stringify(config), venueId, id)
  }
  return affected.length
}
