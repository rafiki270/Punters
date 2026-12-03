import assert from 'node:assert/strict'
import { after, before, test } from 'node:test'
import { type TestServer, start } from './harness.ts'

let t: TestServer
before(async () => {
  t = await start()
  await t.rpc('venue.setup', { name: 'Fry Days', kind: 'takeaway' })
})
after(() => t.close())

test('a new TV shows an eight-character code; typing it in adds the TV', async () => {
  const first = await t.tv()
  assert.equal(first.feed.screen, null)
  assert.match(first.feed.code, /^[A-Z2-9]{8}$/)
  await assert.rejects(t.rpc('screens.add', { code: 'ZZZZ-ZZZZ' }), /No TV is showing that code/)

  // Typed the way people type: lower case, with the dash.
  const typed = `${first.feed.code.slice(0, 4)}-${first.feed.code.slice(4)}`.toLowerCase()
  const screen = await t.rpc('screens.add', { code: typed })
  assert.deepEqual([screen.name, screen.paired], ['Screen 1', true])
  const again = await t.tv(first.key)
  assert.equal(again.key, first.key, 'the TV keeps its identity across restarts')
  assert.equal(again.feed.venue.name, 'Fry Days')
  assert.deepEqual(again.feed.slides.map((s: any) => s.layout), ['menu'])
})

test('a wall can be planned before the TVs exist, then TVs paired to it', async () => {
  const planned = await t.rpc('screens.create', { name: 'Above the till', portrait: true })
  assert.deepEqual([planned.paired, planned.online, planned.width, planned.height], [false, false, 1080, 1920])
  await t.rpc('screens.update', { id: planned.id, portrait: false })
  assert.equal((await t.rpc('venue.get')).screens.find((s: any) => s.id === planned.id).width, 1920)

  const tv = await t.tv(undefined, { width: 3840, height: 2160 })
  const paired = await t.rpc('screens.add', { code: tv.feed.code, screenId: planned.id })
  assert.deepEqual([paired.id, paired.paired, paired.width], [planned.id, true, 3840])
  assert.equal((await t.tv(tv.key)).feed.screen.name, 'Above the till')

  const other = await t.tv()
  await assert.rejects(t.rpc('screens.add', { code: other.feed.code, screenId: planned.id }), /already has a TV/)
})

test('releasing a TV keeps the screen and puts a new code on the TV', async () => {
  const snap = await t.rpc('venue.get')
  const screen = snap.screens.find((s: any) => s.name === 'Above the till')
  const tv = await t.tv()
  const second = await t.rpc('screens.add', { code: tv.feed.code })
  await t.rpc('screens.release', { id: second.id })
  const after = await t.tv(tv.key)
  assert.equal(after.key, tv.key, 'same TV, same identity')
  assert.equal(after.feed.screen, null)
  assert.notEqual(after.feed.code, tv.feed.code, 'a used code is never shown again')
  const kept = (await t.rpc('venue.get')).screens.find((s: any) => s.id === second.id)
  assert.deepEqual([kept.paired, kept.playlistId !== null], [false, true])
  await t.rpc('screens.remove', { id: second.id })
  assert.ok(screen)
})

test('screens are ordered, renamed, turned and removed', async () => {
  let screens = (await t.rpc('venue.get')).screens
  assert.deepEqual(screens.map((s: any) => s.name), ['Screen 1', 'Above the till'])
  const [a, b] = screens
  await t.rpc('screens.order', { ids: [b.id, a.id] })
  await t.rpc('screens.update', { id: b.id, name: 'By the door', rotation: 90 })
  screens = (await t.rpc('venue.get')).screens
  assert.deepEqual(screens.map((s: any) => [s.name, s.position, s.rotation]), [['By the door', 0, 90], ['Screen 1', 1, 0]])
  await t.rpc('screens.remove', { id: b.id })
  assert.deepEqual((await t.rpc('venue.get')).screens.map((s: any) => [s.name, s.position]), [['Screen 1', 0]])
})

test('slides: add, edit, duplicate, reorder, switch off', async () => {
  const screen = (await t.rpc('venue.get')).screens[0]
  const pair = await t.rpc('slides.add', { screenId: screen.id, layout: 'pictures', durationSec: 12 })
  const empty = { id: null, fit: 'contain' }
  assert.deepEqual(pair.config.pictures.length, 2)
  assert.equal(pair.config.arrange, 'side')
  // Each picture area chooses fit or fill for itself.
  const edited = await t.rpc('slides.update', { id: pair.id, config: { arrange: 'stack', pictures: [{ id: null, fit: 'cover' }, empty] } })
  assert.deepEqual([edited.config.arrange, edited.config.pictures.map((p: any) => p.fit)], ['stack', ['cover', 'contain']])
  // A menu with two pictures stacked beside it.
  const side = await t.rpc('slides.add', { screenId: screen.id, layout: 'menu-media', config: { side: 'right', pictures: [empty, empty, empty] } })
  assert.equal(side.config.pictures.length, 2, 'at most two picture areas beside a menu')
  await t.rpc('slides.delete', { id: side.id })
  const copy = await t.rpc('slides.duplicate', { id: pair.id })
  let slides = (await t.rpc('venue.get')).slides
  assert.deepEqual(slides.map((s: any) => s.layout), ['menu', 'pictures', 'pictures'])
  await t.rpc('slides.order', { ids: [copy.id, slides[0].id, pair.id] })
  await t.rpc('slides.update', { id: pair.id, enabled: false })
  slides = (await t.rpc('venue.get')).slides
  assert.deepEqual(slides.map((s: any) => s.id), [copy.id, slides[1].id, pair.id])
  await t.rpc('slides.delete', { id: copy.id })
  await assert.rejects(t.rpc('slides.add', { screenId: screen.id, layout: 'hologram' }))
})

test('sharing slides across screens keeps each screen\'s own, and separating brings them back', async () => {
  const tvB = await t.tv()
  const a = (await t.rpc('venue.get')).screens[0]
  const b = await t.rpc('screens.add', { code: tvB.feed.code })
  const own = b.playlistId
  await t.rpc('slides.add', { screenId: b.id, layout: 'message', config: { title: 'Only on B' } })

  await t.rpc('screens.share', { id: b.id, withId: a.id, mode: 'spread' })
  let snap = await t.rpc('venue.get')
  assert.equal(snap.screens.find((s: any) => s.id === b.id).playlistId, a.playlistId)
  assert.equal(snap.playlists.find((p: any) => p.id === a.playlistId).mode, 'spread')
  assert.ok(snap.slides.some((s: any) => s.playlistId === own && s.config.title === 'Only on B'), 'its own slides are kept')
  const feed = (await t.tv(tvB.key)).feed
  assert.deepEqual([feed.ordinal, feed.linkedCount], [1, 2])

  await t.rpc('screens.unshare', { id: b.id })
  snap = await t.rpc('venue.get')
  assert.equal(snap.screens.find((s: any) => s.id === b.id).playlistId, own, 'back on its own slides')
  assert.deepEqual(snap.slides.filter((s: any) => s.playlistId === own).map((s: any) => s.layout), ['menu', 'message'])

  // Separating from the other side: the host keeps its slides, the follower gets its own back.
  await t.rpc('screens.share', { id: b.id, withId: a.id, mode: 'mirror' })
  await t.rpc('screens.unshare', { id: a.id })
  snap = await t.rpc('venue.get')
  assert.equal(snap.screens.find((s: any) => s.id === b.id).playlistId, own)

  // Removing a screen whose slides another is showing hands them over rather than blanking it.
  await t.rpc('screens.share', { id: b.id, withId: a.id, mode: 'mirror' })
  const layouts = snap.slides.filter((s: any) => s.playlistId === a.playlistId).map((s: any) => s.layout)
  await t.rpc('screens.remove', { id: a.id })
  snap = await t.rpc('venue.get')
  const left = snap.screens.find((s: any) => s.id === b.id)
  assert.deepEqual(snap.slides.filter((s: any) => s.playlistId === left.playlistId).map((s: any) => s.layout), layouts)
  assert.equal(snap.playlists.length, snap.screens.length)
})

test('pause holds the picture and resume carries on from the same place', async () => {
  const a = (await t.rpc('venue.get')).screens[0]
  const paused = await t.rpc('screens.pause', { id: a.id, paused: true })
  assert.ok(paused.pausedAtMs)
  await new Promise((resolve) => setTimeout(resolve, 30))
  const resumed = await t.rpc('screens.pause', { id: a.id, paused: false })
  assert.equal(resumed.pausedAtMs, null)
  assert.ok(resumed.epochMs >= paused.epochMs + 25, 'the start time moves by the time spent paused')
})

test('tonight: a guest photo goes up, and comes down by itself', async () => {
  const sharp = (await import('sharp')).default
  const png = await sharp({ create: { width: 800, height: 600, channels: 3, background: '#335577' } }).png().toBuffer()
  const photo = await t.rpc('media.upload', { name: 'sam.png', base64: png.toString('base64') })
  const extra = await t.rpc('screens.create', { name: 'Spare' })
  const a = (await t.rpc('venue.get')).screens[0]
  const b = extra

  const [first] = await t.rpc('spotlight.show', { mediaId: photo.id, screenIds: [a.id], until: 'next', caption: 'Happy birthday Sam' })
  assert.deepEqual([first.layout, first.until, first.expiresAt, first.config.caption], ['media', 'next', null, 'Happy birthday Sam'])

  // "Until the next one arrives": the next one replaces it.
  await t.rpc('spotlight.show', { mediaId: photo.id, screenIds: [a.id], until: 'next', caption: 'Welcome, Priya' })
  let temp = (await t.rpc('venue.get')).slides.filter((s: any) => s.until)
  assert.deepEqual(temp.map((s: any) => s.config.caption), ['Welcome, Priya'])

  // "Just for tonight", on both screens, taking the screen to itself.
  const soon = Date.now() + 60
  const shown = await t.rpc('spotlight.show', { mediaId: photo.id, screenIds: [a.id, b.id], until: 'tonight', expiresAt: soon, solo: true })
  assert.equal(shown.length, 2)
  assert.ok(shown.every((s: any) => s.solo && s.expiresAt === soon))
  await assert.rejects(t.rpc('spotlight.show', { mediaId: photo.id, screenIds: [a.id], until: 'tonight', expiresAt: 5 }), /already passed/)

  await t.rpc('spotlight.clear', { screenIds: [b.id] })
  temp = (await t.rpc('venue.get')).slides.filter((s: any) => s.until)
  assert.equal(temp.length, 1)
  await t.rpc('spotlight.clear')
  assert.equal((await t.rpc('venue.get')).slides.filter((s: any) => s.until).length, 0)
  await assert.rejects(t.rpc('ai.fun_photo', { mediaId: photo.id, style: 'pirate' }), /image AI key/)
})
