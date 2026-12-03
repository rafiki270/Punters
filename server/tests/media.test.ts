import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { after, before, test } from 'node:test'
import sharp from 'sharp'
import { type TestServer, settle, start } from './harness.ts'

let t: TestServer
let photo: any
before(async () => {
  t = await start()
  await t.rpc('venue.setup', { name: 'Cafe', kind: 'cafe' })
  const png = await sharp({ create: { width: 3000, height: 2000, channels: 3, background: { r: 180, g: 90, b: 40 } } }).png().toBuffer()
  photo = await t.rpc('media.upload', { name: 'flat-white.png', base64: png.toString('base64') })
})
after(() => t.close())

// `/files/<venue>/<id>/<file>` is served from `<data>/media/<venue>/<id>/<file>`.
const onDisk = (url: string) => path.join(t.dir, url.replace('/files/', 'media/'))

test('an upload is stored once and as a ladder of smaller versions', () => {
  assert.equal(photo.name, 'flat-white')
  assert.deepEqual([photo.width, photo.height], [3000, 2000])
  assert.deepEqual(photo.variants.map((v: any) => v.label), ['thumb', 'sm', 'md', 'lg', 'orig'])
  const thumb = photo.variants[0]
  assert.deepEqual([thumb.width, thumb.height], [320, 213])
  assert.ok(thumb.bytes < 5000, 'the thumbnail is tiny')
  for (const v of photo.variants) assert.ok(fs.existsSync(onDisk(v.url)), v.url)
  assert.match(photo.color, /^#[0-9a-f]{6}$/)
})

test('a small picture is never enlarged', async () => {
  const png = await sharp({ create: { width: 200, height: 100, channels: 3, background: '#224466' } }).png().toBuffer()
  const small = await t.rpc('media.upload', { name: 'icon.png', base64: png.toString('base64') })
  assert.deepEqual(small.variants.map((v: any) => [v.label, v.width]), [['thumb', 200], ['orig', 200]])
})

test('something that is not a picture is refused', async () => {
  await assert.rejects(t.rpc('media.upload', { name: 'x.png', base64: Buffer.from('not a picture at all').toString('base64') }), /not a picture/)
})

test('crop and resize make a new picture and keep the original', async () => {
  const edited = await t.rpc('media.edit', { id: photo.id, crop: { x: 0.25, y: 0, w: 0.5, h: 1 }, maxSide: 1000 })
  assert.deepEqual([edited.width, edited.height, edited.source, edited.parentId], [750, 1000, 'edit', photo.id])
  assert.ok((await t.rpc('venue.get')).media.some((m: any) => m.id === edited.id))
})

test('enhancing without an AI key still works, on the machine itself', async () => {
  const job = await t.rpc('ai.enhance_photo', { mediaId: photo.id, strength: 3 })
  const done = await settle(t, job.id)
  assert.equal(done.status, 'done', done.error)
  const result = (await t.rpc('venue.get')).media.find((m: any) => m.id === done.resultMediaId)
  assert.deepEqual([result.source, result.parentId, result.width], ['enhance', photo.id, 3000])
})

test('landscape to portrait keeps the whole picture', async () => {
  const done = await settle(t, (await t.rpc('ai.reformat', { mediaId: photo.id, to: 'portrait' })).id)
  assert.equal(done.status, 'done', done.error)
  const result = (await t.rpc('venue.get')).media.find((m: any) => m.id === done.resultMediaId)
  assert.ok(result.height > result.width)
  assert.equal(result.source, 'reformat')
  await assert.rejects(t.rpc('ai.reformat', { mediaId: photo.id, to: 'portrait', how: 'rearrange' }), /image AI key/)
})

test('AI-only features say what they need instead of failing oddly', async () => {
  assert.deepEqual(await t.rpc('ai.status').then((s) => [s.research, s.images]), [false, false])
  await assert.rejects(t.rpc('ai.research_item', { name: 'Negroni' }), /Anthropic key/)
  await assert.rejects(t.rpc('ai.generate_background', { idea: 'hops' }), /image AI key/)
})

test('a drawn background in the venue colour can be set in one call', async () => {
  for (const style of ['glow', 'spotlight', 'grain', 'stripes', 'dots', 'waves', 'boards', 'tiles']) {
    const made = await t.rpc('media.draw_background', { style, color: '#b4532a', use: style === 'tiles' })
    assert.deepEqual([made.width, made.height], [2560, 1440], style)
  }
  const snap = await t.rpc('venue.get')
  assert.equal(snap.media.find((m: any) => m.id === snap.venue.look.backgroundId).name, 'Tiles background')
})

test('a logo is trimmed and shrunk, and keeps its transparency', async () => {
  // A round mark in the middle of a huge transparent canvas, as logos often arrive.
  const svg = '<svg xmlns="http://www.w3.org/2000/svg" width="4000" height="3000"><ellipse cx="2000" cy="1500" rx="1000" ry="400" fill="#c81e28"/></svg>'
  const canvas = await sharp(Buffer.from(svg)).png().toBuffer()
  const raw = await t.rpc('media.upload', { name: 'logo.png', base64: canvas.toString('base64') })
  const { logo, notes } = await t.rpc('look.set_logo', { mediaId: raw.id })
  assert.equal(logo.width, 1200)
  assert.ok(Math.abs(logo.height - 480) <= 2, `height ${logo.height}`)
  assert.match(notes.join(' '), /Trimmed/)
  assert.match(notes.join(' '), /Shrunk from 20\d\d/)
  assert.doesNotMatch(notes.join(' '), /solid background/)
  assert.equal((await t.rpc('venue.get')).venue.look.logoId, logo.id)
  const thumb = await sharp(onDisk(logo.variants[0].url)).metadata()
  assert.equal(thumb.hasAlpha, true, 'the small versions keep the transparent background')

  const solid = await sharp({ create: { width: 120, height: 80, channels: 3, background: '#ffffff' } }).png().toBuffer()
  const tiny = await t.rpc('media.upload', { name: 'tiny.png', base64: solid.toString('base64') })
  const second = await t.rpc('look.set_logo', { mediaId: tiny.id })
  assert.match(second.notes.join(' '), /small/)
  assert.match(second.notes.join(' '), /solid background/)
})

test('an improved copy can take the place of its original everywhere', async () => {
  const section = (await t.rpc('venue.get')).sections[0]
  const item = await t.rpc('menu.add_item', { sectionId: section.id, name: 'Latte', imageId: photo.id })
  const better = await t.rpc('media.edit', { id: photo.id, maxSide: 800 })
  assert.deepEqual(await t.rpc('media.replace_uses', { fromId: photo.id, toId: better.id }), { replaced: 1 })
  assert.equal((await t.rpc('venue.get')).items.find((i: any) => i.id === item.id).imageId, better.id)
  await t.rpc('menu.delete_item', { id: item.id })
})

test('deleting a picture says where it was used and clears those places', async () => {
  const snap = await t.rpc('venue.get')
  const section = snap.sections[0]
  const item = await t.rpc('menu.add_item', { sectionId: section.id, name: 'Flat white', imageId: photo.id })
  const tv = await t.tv()
  const screen = await t.rpc('screens.add', { code: tv.feed.code })
  const slide = await t.rpc('slides.add', { screenId: screen.id, layout: 'media', config: { pictures: [{ id: photo.id, fit: 'contain' }] } })
  await t.rpc('look.update', { logoId: photo.id })
  assert.deepEqual((await t.rpc('media.usage', { id: photo.id })).usedIn, ['Photo of Flat white', 'Your logo', 'A slide'])
  assert.deepEqual((await t.tv(tv.key)).feed.media.map((m: any) => m.id).includes(photo.id), true)

  await t.rpc('media.delete', { id: photo.id })
  const after = await t.rpc('venue.get')
  assert.equal(after.items.find((i: any) => i.id === item.id).imageId, null)
  assert.equal(after.venue.look.logoId, null)
  assert.deepEqual(after.slides.find((s: any) => s.id === slide.id).config.pictures, [{ id: null, fit: 'contain' }])
  assert.ok(!fs.existsSync(path.dirname(onDisk(photo.variants[0].url))))
})

test('badges and serving names persist separately from beer photos and prices', async () => {
  const section = await t.rpc('menu.add_section', { name: 'Guest taps', kind: 'tap' })
  assert.deepEqual(section.priceLabels, ['Half','Pint'])
  await t.rpc('menu.update_section', { id: section.id, servingNames: { Half:'0.3 L', Pint:'0.5 L' } })
  const png = await sharp({create:{ width:100, height:100, channels:3, background:'#123456' }}).png().toBuffer()
  const badge = await t.rpc('media.upload', { name:'badge.png', base64:png.toString('base64') })
  const item = await t.rpc('menu.add_item', { sectionId:section.id, name:'Amber', badgeId:badge.id, badgeSize:84,
    servingNames:{ Half:'Third' }, prices:{Half:200, Pint:500}, description:'Citrus', style:'IPA' })
  assert.equal(item.badgeId, badge.id)
  assert.equal(item.badgeSize, 84)
  assert.equal(item.imageId, null)
  await assert.rejects(t.rpc('menu.update_item', {id:item.id, badgeId:'missing'}), /picture/)
  await t.rpc('media.delete', {id:badge.id})
  const saved = (await t.rpc('venue.get')).items.find((i: any) => i.id === item.id)
  assert.equal(saved.badgeId, null)
  assert.deepEqual(saved.prices, {Half:200, Pint:500})
  assert.deepEqual(saved.servingNames, {Half:'Third'})
})
