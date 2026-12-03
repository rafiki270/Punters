import fs from 'node:fs'
import path from 'node:path'
import { randomUUID } from 'node:crypto'
import type { MediaVariant } from '@punters/shared'
import type { Db } from '../db.ts'
import { mediaDir } from '../config.ts'

const CHUNK = 1024 * 1024

/** Keep video writes bounded and commit every chunk with the media row. */
export function storeVariant(db: Db, venueId: string, mediaId: string, variant: MediaVariant): void {
  const name = path.basename(variant.url)
  const file = path.join(mediaDir(), venueId, mediaId, name)
  const fd = fs.openSync(file, 'r')
  try {
    if (fs.fstatSync(fd).size !== variant.bytes) throw new Error(`Incomplete media file: ${mediaId}/${name}`)
    const buffer = Buffer.allocUnsafe(Math.min(CHUNK, variant.bytes))
    let seq = 0
    let offset = 0
    do {
      const n = fs.readSync(fd, buffer, 0, Math.min(buffer.length, variant.bytes - offset), offset)
      if (!n && offset < variant.bytes) throw new Error(`Could not read media file: ${mediaId}/${name}`)
      db.run('INSERT INTO media_chunk (venue_id, media_id, filename, seq, bytes) VALUES (?, ?, ?, ?, ?)',
        venueId, mediaId, name, seq++, buffer.subarray(0, n))
      offset += n
    } while (offset < variant.bytes)
  } finally {
    fs.closeSync(fd)
  }
}

/** Restore the serving copy atomically so Range requests still work for videos. */
function restore(db: Db, venueId: string, mediaId: string, name: string, file: string, expected: number): void {
  fs.mkdirSync(path.dirname(file), { recursive: true })
  const temp = file + '.' + randomUUID() + '.tmp'
  try {
    const fd = fs.openSync(temp, 'wx')
    try {
      const chunks = db.sql.prepare('SELECT bytes FROM media_chunk WHERE venue_id = ? AND media_id = ? AND filename = ? ORDER BY seq')
      for (const row of chunks.iterate(venueId, mediaId, name)) fs.writeFileSync(fd, row.bytes as Uint8Array)
      if (fs.fstatSync(fd).size !== expected) throw new Error(`Incomplete SQLite media: ${mediaId}/${name}`)
    } finally {
      fs.closeSync(fd)
    }
    fs.renameSync(temp, file)
  } finally {
    fs.rmSync(temp, { force: true })
  }
}

/** Import legacy uploads on first open. A SQLite backup alone can rebuild the file cache. */
export function reconcileMedia(db: Db): void {
  for (const row of db.all<{ id: string; venue_id: string; variants: string }>('SELECT id, venue_id, variants FROM media')) {
    const variants: MediaVariant[] = JSON.parse(row.variants)
    for (const variant of variants) {
      const name = path.basename(variant.url)
      const file = path.join(mediaDir(), row.venue_id, row.id, name)
      const stored = db.get('SELECT 1 FROM media_chunk WHERE venue_id = ? AND media_id = ? AND filename = ? AND seq = 0',
        row.venue_id, row.id, name)
      const size = fs.statSync(file, { throwIfNoEntry: false })?.size
      if (stored) {
        if (size !== variant.bytes) restore(db, row.venue_id, row.id, name, file, variant.bytes)
      } else if (size === variant.bytes) {
        db.tx(() => storeVariant(db, row.venue_id, row.id, variant))
      } else {
        console.warn(`Legacy media file missing or incomplete: ${row.id}/${name}. Restore the original media directory to import it.`)
      }
    }
  }
}
