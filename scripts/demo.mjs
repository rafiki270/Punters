// Fills a running, empty Punters server with a demo pub: 34 taps, 30 cocktails,
// food with photos, posters, a logo and three screens. For trying things out.
//
//   node scripts/demo.mjs                      (server on http://localhost:4400)
//   node scripts/demo.mjs http://192.168.1.20  (another server)
import sharp from 'sharp'

const base = process.argv[2] ?? 'http://localhost:4400'

async function rpc(name, input = {}) {
  const response = await fetch(`${base}/api/rpc/${name}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(input) })
  const body = await response.json()
  if (!body.ok) throw new Error(`${name}: ${body.error}`)
  return body.result
}

const png = (svg) => sharp(Buffer.from(svg)).png().toBuffer()
const upload = async (name, svg) => rpc('media.upload', { name, base64: (await png(svg)).toString('base64') })

/** A stand-in for a photo of a plate or a glass. */
const plate = (a, b, c) => `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="900">
  <defs><radialGradient id="g" cx="50%" cy="45%" r="60%"><stop offset="0" stop-color="${a}"/><stop offset="1" stop-color="${b}"/></radialGradient></defs>
  <rect width="1200" height="900" fill="url(#g)"/><ellipse cx="600" cy="520" rx="360" ry="250" fill="#f6f1e7"/><ellipse cx="600" cy="500" rx="250" ry="170" fill="${c}"/>
  <ellipse cx="540" cy="460" rx="90" ry="50" fill="#fff" opacity=".25"/></svg>`

const poster = (bg, fg, big, small, w = 1080, h = 1920) => `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}">
  <rect width="${w}" height="${h}" fill="${bg}"/><rect x="${w * 0.06}" y="${h * 0.04}" width="${w * 0.88}" height="${h * 0.92}" fill="none" stroke="${fg}" stroke-width="8"/>
  <text x="50%" y="42%" text-anchor="middle" font-family="Arial Black, Arial" font-weight="900" font-size="${w * 0.17}" fill="${fg}">${big[0]}</text>
  <text x="50%" y="${42 + (w > h ? 22 : 11)}%" text-anchor="middle" font-family="Arial Black, Arial" font-weight="900" font-size="${w * 0.17}" fill="${fg}">${big[1] ?? ''}</text>
  <text x="50%" y="${w > h ? 86 : 72}%" text-anchor="middle" font-family="Arial" font-weight="700" font-size="${w * 0.055}" fill="${fg}">${small}</text></svg>`

const BEERS = [
  ['Landlord', "Timothy Taylor's", 'Pale ale', 4.3], ['Jarl', 'Fyne Ales', 'Citra session ale', 3.8], ['Plum Porter', 'Titanic', 'Porter', 4.9], ['Neck Oil', 'Beavertown', 'Session IPA', 4.3],
  ['Gamma Ray', 'Beavertown', 'American pale ale', 5.4], ['London Pride', "Fuller's", 'Best bitter', 4.1], ['ESB', "Fuller's", 'Extra special bitter', 5.5], ['Proper Job', 'St Austell', 'IPA', 4.5],
  ['Tribute', 'St Austell', 'Cornish pale ale', 4.2], ['Old Peculier', 'Theakston', 'Old ale', 5.6], ['Harvest Pale', 'Castle Rock', 'Golden ale', 3.8], ['Bishops Farewell', 'Oakham', 'Golden ale', 4.6],
  ['Citra', 'Oakham', 'Pale ale', 4.2], ['Punk IPA', 'BrewDog', 'IPA', 5.4], ['Lost Lager', 'BrewDog', 'Pilsner', 4.5], ['Camden Hells', 'Camden Town', 'Lager', 4.6],
  ['Camden Pale', 'Camden Town', 'Pale ale', 4.0], ['Guinness', 'St James’s Gate', 'Stout', 4.2], ['Black Sheep', 'Black Sheep', 'Best bitter', 3.8], ['Doom Bar', "Sharp's", 'Amber ale', 4.0],
  ['Atlantic', "Sharp's", 'Pale ale', 4.2], ['Hophead', 'Dark Star', 'Golden ale', 3.8], ['American Pale', 'Dark Star', 'Pale ale', 4.7], ['Wainwright', 'Thwaites', 'Golden ale', 4.1],
  ['Abbot Ale', 'Greene King', 'Premium bitter', 5.0], ['Hobgoblin', 'Wychwood', 'Ruby ale', 4.5], ['Brooklyn Lager', 'Brooklyn', 'Vienna lager', 5.2], ['Pilsner Urquell', 'Plzeňský Prazdroj', 'Pilsner', 4.4],
  ['Peroni', 'Peroni', 'Lager', 5.1], ['Aspall', 'Aspall', 'Cyder', 4.5], ['Rosie’s Pig', 'Westons', 'Cloudy cider', 4.8], ['Lucky Saint', 'Lucky Saint', 'Alcohol-free lager', 0.5],
  ['Elvis Juice', 'BrewDog', 'Grapefruit IPA', 5.1], ['Soundwave', 'Siren', 'West coast IPA', 5.6], ['Broken Dream', 'Siren', 'Breakfast stout', 6.5], ['Table Beer', 'The Kernel', 'Table beer', 3.0],
]
const SHADES = ['#e2b23c', '#d99a2b', '#3a1d10', '#e8c04a', '#c9862b', '#a6551f', '#8b3d17', '#e0a52f']

const COCKTAILS = [
  ['Negroni', 'Gin, Campari, sweet vermouth'], ['Old Fashioned', 'Bourbon, sugar, bitters, orange'], ['Margarita', 'Tequila, triple sec, lime'], ['Espresso Martini', 'Vodka, coffee liqueur, espresso'],
  ['Mojito', 'White rum, mint, lime, soda'], ['Daiquiri', 'White rum, lime, sugar'], ['Aperol Spritz', 'Aperol, prosecco, soda'], ['Whiskey Sour', 'Bourbon, lemon, sugar, egg white'],
  ['Manhattan', 'Rye, sweet vermouth, bitters'], ['Cosmopolitan', 'Vodka, triple sec, cranberry, lime'], ['Paloma', 'Tequila, grapefruit, lime, soda'], ['Dark ’n’ Stormy', 'Dark rum, ginger beer, lime'],
  ['Moscow Mule', 'Vodka, ginger beer, lime'], ['Pornstar Martini', 'Vanilla vodka, passion fruit, prosecco'], ['French 75', 'Gin, lemon, sugar, champagne'], ['Tom Collins', 'Gin, lemon, sugar, soda'],
  ['Bramble', 'Gin, lemon, blackberry liqueur'], ['Mai Tai', 'Rum, orange curaçao, orgeat, lime'], ['Piña Colada', 'Rum, coconut, pineapple'], ['Bloody Mary', 'Vodka, tomato, spice, celery'],
  ['Caipirinha', 'Cachaça, lime, sugar'], ['Sazerac', 'Rye, absinthe, sugar, bitters'], ['Boulevardier', 'Bourbon, Campari, sweet vermouth'], ['Gimlet', 'Gin, lime cordial'],
  ['Sidecar', 'Cognac, triple sec, lemon'], ['Amaretto Sour', 'Amaretto, lemon, egg white'], ['Clover Club', 'Gin, raspberry, lemon, egg white'], ['Penicillin', 'Scotch, honey, ginger, lemon'],
  ['Long Island Iced Tea', 'Vodka, rum, gin, tequila, cola'], ['White Russian', 'Vodka, coffee liqueur, cream'],
]

const FOOD = [
  ['Classic burger', 'Beef patty, lettuce, tomato, house sauce', ['#7a4a22', '#3a2412', '#a8632b']], ['Cheeseburger', 'Double cheddar, pickles, onion', ['#8a5a22', '#3a2412', '#d9a02b']],
  ['Halloumi burger', 'Grilled halloumi, chilli jam, rocket', ['#5a7a32', '#22341a', '#e8d9a0'], ['vegetarian']], ['Fish and chips', 'Beer-battered haddock, mushy peas', ['#2a5a7a', '#122a3a', '#e0b860']],
  ['Buttermilk chicken', 'Crispy thigh, slaw, hot honey', ['#7a2a22', '#3a1412', '#d98a3a'], ['spicy']], ['Mac and cheese', 'Three cheeses, crumb top', ['#8a7a22', '#3a3412', '#f0c040'], ['vegetarian']],
  ['Loaded fries', 'Cheese sauce, bacon, spring onion', ['#7a6a22', '#3a3012', '#e8b030']], ['Garden salad', 'Leaves, radish, seeds, lemon dressing', ['#3a7a32', '#16341a', '#8ac060'], ['vegan', 'gluten-free']],
]

console.log(`Filling ${base} with a demo pub…`)
const start = await rpc('venue.get')
if (start.venue.ready) throw new Error('This server already has a venue set up. The demo only fills an empty one.')
await rpc('venue.setup', { name: 'The Crown & Anchor', kind: 'pub' })
const sections = (await rpc('venue.get')).sections
const taps = sections.find((s) => s.kind === 'tap')
const cocktails = sections.find((s) => s.kind === 'cocktail')
const wines = sections.find((s) => s.kind === 'drink')

await rpc('menu.update_section', { id: taps.id, taps: 34 })
for (const [index, [name, maker, style, abv]] of BEERS.entries()) {
  const pint = 480 + Math.round(abv * 28) + (index % 4) * 10
  const beer = await rpc('menu.add_item', { sectionId: taps.id, name, maker, style, abv, color: SHADES[index % SHADES.length], prices: { Pint: pint, Half: Math.round(pint / 2 / 5) * 5 }, tags: abv < 1 ? ['alcohol-free'] : index % 9 === 4 ? ['guest'] : [] })
  if (index < 34 && index !== 12 && index !== 27) await rpc('taps.assign', { sectionId: taps.id, tap: index + 1, itemId: beer.id })
  if (index === 6) await rpc('menu.set_status', { id: beer.id, status: 'out' })
}
for (const [index, [name, description]] of COCKTAILS.entries()) {
  const made = await rpc('menu.add_item', { sectionId: cocktails.id, name, description, prices: { '': 850 + (index % 5) * 50 } })
  if (index === 9 || index === 21) await rpc('menu.set_status', { id: made.id, status: 'off' })
}
await rpc('menu.update_section', { id: wines.id, priceLabels: ['175ml', 'Bottle'] })
for (const [name, maker, style, glass] of [['Picpoul de Pinet', 'Languedoc', 'White', 720], ['Sauvignon Blanc', 'Marlborough', 'White', 780], ['Rioja Crianza', 'Rioja', 'Red', 760], ['Malbec', 'Mendoza', 'Red', 800], ['Provence Rosé', 'Provence', 'Rosé', 820], ['Prosecco', 'Veneto', 'Sparkling', 700]]) {
  await rpc('menu.add_item', { sectionId: wines.id, name, maker, style, prices: { '175ml': glass, Bottle: glass * 3 + 300 } })
}
const food = await rpc('menu.add_section', { name: 'From the kitchen', kind: 'food' })
for (const [name, description, colours, tags = []] of FOOD) {
  const photo = await upload(name, plate(...colours))
  await rpc('menu.add_item', { sectionId: food.id, name, description, imageId: photo.id, tags, prices: { '': 900 + name.length * 25 } })
}

const quiz = await upload('Quiz night poster', poster('#12203a', '#f2b33d', ['QUIZ', 'NIGHT'], 'Thursdays from 8pm'))
const roast = await upload('Sunday roast poster', poster('#3a1a12', '#f6ead8', ['SUNDAY', 'ROAST'], 'Served 12 till 6'))
const happy = await upload('Happy hour', poster('#0f3a2e', '#ffffff', ['2 FOR 1'], 'Cocktails, 5 till 7, every day', 1920, 1080))
const bar = await upload('The bar', plate('#5a3a22', '#1a1008', '#c98a3a'))
const mark = await upload('Logo', `<svg xmlns="http://www.w3.org/2000/svg" width="900" height="500"><circle cx="450" cy="250" r="150" fill="none" stroke="#f2b33d" stroke-width="18"/><text x="450" y="280" text-anchor="middle" font-family="Georgia" font-weight="700" font-size="92" fill="#f6ead8">C&amp;A</text></svg>`)
await rpc('look.set_logo', { mediaId: mark.id })

const one = await rpc('screens.create', { name: 'Left of the bar' })
const two = await rpc('screens.create', { name: 'Above the till' })
const three = await rpc('screens.create', { name: 'By the door', portrait: true })
const slides = (await rpc('venue.get')).slides
const first = (screen) => slides.find((s) => s.playlistId === screen.playlistId)
await rpc('slides.update', { id: first(one).id, config: { sections: [taps.id] } })
await rpc('slides.update', { id: first(two).id, layout: 'menu-media', config: { sections: [cocktails.id], side: 'right', pictures: [{ id: bar.id, fit: 'cover' }, { id: happy.id, fit: 'cover' }] } })
await rpc('slides.add', { screenId: two.id, layout: 'cards', config: { sections: [food.id] } })
await rpc('slides.update', { id: first(three).id, layout: 'media', config: { pictures: [{ id: quiz.id, fit: 'cover' }] } })
await rpc('slides.add', { screenId: three.id, layout: 'media', config: { pictures: [{ id: roast.id, fit: 'cover' }] } })
console.log(`Done. Open ${base}/ for the admin and ${base}/tv on a TV.`)
