import assert from 'node:assert/strict'
import { test } from 'node:test'
import sharp from 'sharp'
import { start } from './harness.ts'

test('a saved design keeps an editable layout and a downloadable JPEG without publishing it', async () => {
  const t = await start()
  try {
    await t.rpc('venue.setup', { name: 'JZP', kind: 'pub' })
    const { venue, sections } = await t.rpc('venue.get')
    const jpg = await sharp({ create: { width: 192, height: 108, channels: 3, background: 'red' } }).jpeg().toBuffer()
    const picture = await t.rpc('media.upload', { name: 'Logo', base64: jpg.toString('base64') })
    const look = { ...venue.look, accent: '#A3451F', logoId: picture.id }
    const config = { sections: [sections[0].id], pictures: [{ id: picture.id, fit: 'contain' }] }
    const input = { name: 'JZP wide', look, portrait: false, layout: 'menu-media', config, jpeg: jpg.toString('base64') }
    await assert.rejects(t.rpc('look.save_design', { ...input, jpeg: 'bm90LWpwZw==' }), /JPG/)
    const saved = await t.rpc('look.save_design', input)
    let snap = await t.rpc('venue.get')
    assert.deepEqual(snap.venue.look, venue.look)
    assert.equal(snap.savedDesigns.length, 1)
    assert.equal(snap.savedDesigns[0].id, saved.id)
    assert.deepEqual(snap.savedDesigns[0].config.sections, config.sections)
    assert.equal(snap.savedDesigns[0].look.accent, look.accent)
    const file = saved.variants.find((v: { label: string }) => v.label === 'orig')
    assert.match(file.url, /orig\.jpg$/)
    const res = await t.server.http.inject({ method: 'GET', url: file.url })
    assert.deepEqual(res.rawPayload, jpg)
    await t.rpc('media.rename', { id: saved.id, name: 'Evening' })
    await t.rpc('media.delete', { id: picture.id })
    snap = await t.rpc('venue.get')
    assert.equal(snap.savedDesigns[0].name, 'Evening')
    assert.equal(snap.savedDesigns[0].look.logoId, null)
    assert.equal(snap.savedDesigns[0].config.pictures[0].id, null)
    await t.rpc('media.delete', { id: saved.id })
    assert.equal((await t.rpc('venue.get')).savedDesigns.length, 0)
  } finally {
    await t.close()
  }
})
