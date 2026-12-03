import assert from 'node:assert/strict'
import { after, before, test } from 'node:test'
import { type TestServer, start } from './harness.ts'

let t: TestServer
before(async () => {
  t = await start()
})
after(() => t.close())

test('first-run setup names the venue and gives it starter sections', async () => {
  const before = await t.rpc('venue.get')
  assert.equal(before.venue.ready, false)
  await t.rpc('venue.setup', { name: 'The Crown', kind: 'pub' })
  const snap = await t.rpc('venue.get')
  assert.equal(snap.venue.ready, true)
  assert.equal(snap.venue.look.template, 'taproom')
  assert.deepEqual(snap.sections.map((s: any) => s.kind), ['tap', 'cocktail', 'drink'])
})

test('any beer on any tap: assigning replaces the occupant and moves the beer', async () => {
  const taps = await t.rpc('menu.add_section', { name: 'Cask', kind: 'tap', taps: 34 })
  const a = await t.rpc('menu.add_item', { sectionId: taps.id, name: 'Landlord' })
  const b = await t.rpc('menu.add_item', { sectionId: taps.id, name: 'Jarl' })
  assert.equal(a.status, 'off', 'a new beer waits in the library')

  await t.rpc('taps.assign', { sectionId: taps.id, tap: 5, itemId: a.id })
  await t.rpc('taps.assign', { sectionId: taps.id, tap: 5, itemId: b.id })
  let items = (await t.rpc('venue.get')).items
  assert.deepEqual([items.find((i: any) => i.id === a.id).tap, items.find((i: any) => i.id === a.id).status], [null, 'off'])
  assert.deepEqual([items.find((i: any) => i.id === b.id).tap, items.find((i: any) => i.id === b.id).status], [5, 'on'])

  await t.rpc('taps.assign', { sectionId: taps.id, tap: 34, itemId: b.id })
  items = (await t.rpc('venue.get')).items
  assert.equal(items.filter((i: any) => i.sectionId === taps.id && i.tap === 5).length, 0)

  // Typing a name that does not exist creates the beer and taps it in one go.
  const created = await t.rpc('taps.assign', { sectionId: taps.id, tap: 1, name: 'Plum Porter' })
  assert.deepEqual([created.name, created.tap, created.status], ['Plum Porter', 1, 'on'])

  await assert.rejects(t.rpc('taps.assign', { sectionId: taps.id, tap: 35, itemId: a.id }), /taps 1 to 34/)

  const events = await t.rpc('taps.history', { sectionId: taps.id, tap: 5 })
  assert.deepEqual(events.map((e: any) => `${e.itemName}:${e.type}`), ['Jarl:tapped', 'Landlord:replaced', 'Landlord:tapped'])

  // Fewer taps: what was on the removed taps goes back to the library.
  await t.rpc('menu.update_section', { id: taps.id, taps: 8 })
  items = (await t.rpc('venue.get')).items
  assert.deepEqual([items.find((i: any) => i.id === b.id).tap, items.find((i: any) => i.id === b.id).status], [null, 'off'])
  await assert.rejects(t.rpc('menu.set_status', { id: b.id, status: 'on' }), /on a tap/)
})

test('a cocktail switches on and off in one call and keeps its details', async () => {
  const section = (await t.rpc('venue.get')).sections.find((s: any) => s.kind === 'cocktail')
  const negroni = await t.rpc('menu.add_item', { sectionId: section.id, name: 'Negroni', description: 'Gin, Campari, vermouth', prices: { '': 950 } })
  assert.equal(negroni.status, 'on')
  assert.equal((await t.rpc('menu.set_status', { id: negroni.id, status: 'off' })).status, 'off')
  const back = await t.rpc('menu.set_status', { id: negroni.id, status: 'on' })
  assert.deepEqual([back.status, back.description, back.prices['']], ['on', 'Gin, Campari, vermouth', 950])
})

test('new items take the section default prices; order is kept', async () => {
  const section = await t.rpc('menu.add_section', { name: 'Burgers', kind: 'food' })
  await t.rpc('menu.update_section', { id: section.id, priceLabels: ['Single', 'Meal'], defaultPrices: { Single: 700, Meal: 995 } })
  const one = await t.rpc('menu.add_item', { sectionId: section.id, name: 'Classic' })
  const two = await t.rpc('menu.add_item', { sectionId: section.id, name: 'Cheese' })
  assert.deepEqual(one.prices, { Single: 700, Meal: 995 })
  await t.rpc('menu.order_items', { ids: [two.id, one.id] })
  const items = (await t.rpc('venue.get')).items.filter((i: any) => i.sectionId === section.id)
  assert.deepEqual(items.map((i: any) => i.name), ['Cheese', 'Classic'])
})

test('bad input is refused with a readable message', async () => {
  await assert.rejects(t.rpc('menu.add_item', { sectionId: 'nope', name: 'X' }), /no longer exists/)
  await assert.rejects(t.rpc('menu.add_item', { name: '' }), /sectionId|name/)
  await assert.rejects(t.rpc('no.such_thing'), /Unknown operation/)
})
