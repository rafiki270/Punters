// Run against a new Punters venue. The existing venue guard prevents replacement.
import { readFile } from 'node:fs/promises'

const base = process.argv[2]
if (!base) throw new Error('Supply the URL of an empty Punters server.')
const menu = JSON.parse(await readFile(new URL('./menu.json', import.meta.url), 'utf8'))
async function rpc(name, input = {}) {
  const response = await fetch(new URL('/api/rpc/' + name, base), {
    method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(input),
  })
  const result = await response.json()
  if (!result.ok) throw new Error(name + ': ' + result.error)
  return result.result
}
async function upload(file, name) {
  const bytes = await readFile(new URL('./media/' + file, import.meta.url))
  return (await rpc('media.upload', { name, base64: bytes.toString('base64') })).id
}
const existing = await rpc('venue.get')
if (existing.venue.ready || ['items', 'sections', 'screens', 'media'].some(k => existing[k].length)) {
  throw new Error('This venue already contains data. Choose an empty server.')
}
await rpc('venue.setup', { name: 'Automat Matuška JZP', kind: 'pub' })
await rpc('venue.update', { currency: 'CZK', locale: 'cs-CZ' })
const [taps, shots, wine] = (await rpc('venue.get')).sections
const add = (name, kind) => rpc('menu.add_section', { name, kind })
const change = (s, options) => rpc('menu.update_section', { id: s.id, ...options })
const specials = await add('Na čepu · 5–8', 'tap')
const sizes = ['0,4 l', '1 l']
await change(taps, { name: 'Na čepu · 1–4', taps: 4, priceLabels: sizes, defaultPrices: {} })
await change(specials, { taps: 8, priceLabels: sizes, defaultPrices: {} })
await change(shots, { name: 'Panáky', kind: 'drink', priceLabels: [] })
await change(wine, { name: 'Vína a cider', priceLabels: [] })
const soft = await add('Nealko', 'drink')
const small = await add('K pivu', 'food')
const grill = await add('Z kuchyně', 'food')
const dessert = await add('Sladké', 'food')

for (const [i, [name, slug, style, abv, plato, ibu, first, second]] of menu.beers.entries()) {
  const sectionId = (i < 4 ? taps : specials).id
  const badgeId = await upload('badge-' + slug + '.webp', name + ' · ilustrační znak')
  const item = await rpc('menu.add_item', {
    sectionId, name, maker: 'Matuška', style, abv, description: plato + ' °P · ' + ibu + ' IBU',
    prices: { [sizes[0]]: first * 100, [sizes[1]]: second * 100 }, badgeId, badgeSize: 84,
  })
  await rpc('taps.assign', { sectionId, tap: i + 1, itemId: item.id })
}
for (const [section, names] of [[shots, menu.shots], [wine, menu.wine], [soft, menu.soft]]) {
  for (const name of names) await rpc('menu.add_item', {
    sectionId: section.id, name, prices: name.startsWith('Kombucha') ? { '': 9800 } : {},
  })
}
const photos = {}
for (const [section, dishes] of [[small, menu.small], [grill, menu.grill], [dessert, menu.dessert]]) {
  for (const [name, description, price, slug] of dishes) {
    const imageId = await upload(slug + '.webp', name + ' · ilustrační fotografie')
    photos[slug] = imageId
    await rpc('menu.add_item', { sectionId: section.id, name, description, prices: { '': price * 100 }, imageId })
  }
}
const logo = await upload('wordmark.png', 'Automat Matuška JZP')
await rpc('look.set_logo', { mediaId: logo })
await rpc('look.update', { template: 'slate', headFont: 'barlow-condensed', bodyFont: 'dm-sans',
  background: '#F7F3E9', text: '#20201D', accent: '#A3451F', line: '#D7CEC0', lines: 'rows',
  logoPosition: 'bottom-left', logoSize: 's', logoPlate: 'none', dots: false,
})
const list = (...sections) => ({ type: 'menu', sections: sections.map(s => s.id), columns: 1, details: true, photos: false })
const picture = id => ({ id, fit: 'cover' })
const screens = [
  ['U výčepu', 'panels', { shape: 'side', share: 47, logo: true, panels: [
    { ...list(shots), details: false }, { ...list(wine, soft), details: false },
  ] }],
  ['Pivo · 1–4', 'menu', list(taps)],
  ['Pivo · 5–8', 'menu', list(specials)],
  ['K pivu', 'menu-media', { ...list(small), share: 33, side: 'right', pictures: [picture(photos.bucek)] }],
  ['Z kuchyně', 'menu-media', { ...list(grill, dessert), share: 33, side: 'right', pictures: [picture(photos.burger), picture(photos.ananas)] }],
]
for (const [name, layout, config] of screens) {
  const screen = await rpc('screens.create', { name })
  const slide = (await rpc('venue.get')).slides.find(s => s.playlistId === screen.playlistId)
  await rpc('slides.update', { id: slide.id, layout, config })
}
console.log('Five screens ready.')
