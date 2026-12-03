import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { randomBytes } from 'node:crypto'
import { test } from 'node:test'
import { start } from './harness.ts'

test('legacy and new media survive a SQLite-only restore, including multi-chunk video', async () => {
  const t = await start()
  const { db } = t.server.app
  const { venue } = await t.rpc('venue.get')
  const { reconcileMedia } = await import('../src/media/persistence.ts')
  const { ingestVideo } = await import('../src/media/pipeline.ts')
  const { buildServer } = await import('../src/app.ts')
  const bytes = randomBytes(2 * 1024 * 1024 + 39)
  const source = path.join(t.dir, 'input.webm')
  const file = path.join(t.dir, 'backup.sqlite')
  fs.writeFileSync(source, bytes)
  try {
    const media = await ingestVideo(db, venue.id, source, 'video/webm', { name: 'Long upload' })
    const url = media.variants.find(v => v.label === 'orig')!.url
    const count = () => db.get<{ n: number }>('SELECT COUNT(*) AS n FROM media_chunk WHERE media_id = ? AND venue_id = ?', media.id, venue.id)!.n
    assert.equal(count(), 3)
    db.run('DELETE FROM media_chunk WHERE media_id = ? AND venue_id = ?', media.id, venue.id)
    reconcileMedia(db)
    reconcileMedia(db)
    assert.equal(count(), 3)
    db.run('VACUUM INTO ?', file)
    fs.rmSync(path.dirname(path.join(t.dir, url.replace('/files/', 'media/'))), { recursive: true })
    const restored = await buildServer({ dbFile: file })
    try {
      const result = await restored.http.inject({ method: 'GET', url })
      assert.equal(result.statusCode, 200)
      assert.deepEqual(result.rawPayload, bytes)
    } finally {
      await restored.close()
    }
    await t.rpc('media.delete', { id: media.id })
    assert.equal(count(), 0)
  } finally {
    await t.close()
  }
})
