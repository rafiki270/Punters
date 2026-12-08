import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  DEFAULT_LOOK, editablePanels, PANEL_SHAPES, panelRects, rowTracks, displayedPrices,
  DESIGNS,
  MIN_FONT,
  TEMPLATES,
  buildFrames,
  designOf,
  fitCards,
  fitMenuSlide,
  flow,
  menuRows,
  resolveLook,
  slideConfig,
  slidePictureIds,
} from '../src/index.ts'
import { item, many, section, slide } from './helpers.ts'

const taps = section('taps', { kind: 'tap', name: 'On tap', priceLabels: ['Pint', 'Half'] })
const beers = (n: number) => many(n, 'taps', (i) => ({ tap: i + 1, prices: { Pint: 600, Half: 310 } }))
const cocktails = section('cocktails', { kind: 'cocktail', name: 'Cocktails', position: 1 })
const menu = (over = {}) => slideConfig('menu', over)

for (const portrait of [false, true]) {
  const where = portrait ? 'portrait' : 'landscape'

  test(`35 beers fit one ${where} page at a readable size`, () => {
    const fit = fitMenuSlide(menu(), { sections: [taps], items: beers(35), portrait })
    assert.equal(fit.pages.length, 1)
    assert.ok(fit.font >= MIN_FONT, `font ${fit.font}`)
    assert.equal(fit.pages[0]!.flat().filter((r) => r.type === 'item').length, 35)
  })

  test(`30 cocktails fit one ${where} page`, () => {
    const fit = fitMenuSlide(menu(), { sections: [cocktails], items: many(30, 'cocktails'), portrait })
    assert.equal(fit.pages.length, 1)
    assert.ok(fit.font >= MIN_FONT)
  })

  test(`4 beers on a ${where} screen get bigger text than 35`, () => {
    const few = fitMenuSlide(menu(), { sections: [taps], items: beers(4), portrait })
    const lots = fitMenuSlide(menu(), { sections: [taps], items: beers(35), portrait })
    assert.equal(few.pages.length, 1)
    assert.ok(few.font > lots.font * 1.5, `${few.font} vs ${lots.font}`)
  })
}

test('no column ever holds more rows than its capacity', () => {
  for (const count of [1, 3, 7, 12, 20, 35, 60, 140]) {
    for (const portrait of [false, true]) {
      const fit = fitMenuSlide(menu(), { sections: [taps], items: beers(count), portrait })
      for (const page of fit.pages) {
        assert.ok(page.length <= fit.columns || fit.pages.length > 1)
        for (const column of page) assert.ok(column.length <= fit.rows, `${count}: ${column.length} > ${fit.rows}`)
      }
      const shown = fit.pages.flat(2).filter((r) => r.type === 'item').length
      assert.equal(shown, count)
    }
  }
})

test('a top-corner logo takes rows from the column under it and from no other', () => {
  const look = { ...DEFAULT_LOOK, logoId: 'logo', logoPosition: 'top-right' as const, logoSize: 'l' as const }
  const plain = fitMenuSlide(menu(), { sections: [taps], items: beers(34), portrait: false })
  const fit = fitMenuSlide(menu(), { sections: [taps], items: beers(34), portrait: false, look })
  assert.equal(fit.pages.length, 1)
  assert.equal(fit.columns, 3)
  assert.deepEqual(fit.blocked.map((n) => n > 0), [false, false, true])
  const [first, , last] = fit.pages[0]!
  assert.ok(last!.length + fit.blocked[2]! <= fit.rows)
  assert.ok(first!.length > last!.length, 'the free columns hold more')
  assert.ok(fit.font >= plain.font * 0.9, 'the text barely shrinks, because no band is lost across the top')
  // A logo over the pictures takes nothing from the menu beside them.
  const beside = slide('s', { layout: 'menu-media', config: { side: 'right', pictures: [{}] } })
  const frames = buildFrames([beside], { sections: [taps], items: beers(10), portrait: false, look })
  assert.deepEqual(frames[0]!.menu!.blocked.filter((n) => n > 0), [])
})

test('pages share the rows evenly instead of leaving a stub', () => {
  const look = { ...DEFAULT_LOOK, dots: true }
  const config = slideConfig('menu-media', { side: 'right', share: 50, pictures: [{}] })
  const split = { share: 50, side: 'right' as const }
  const fit = fitMenuSlide(config, { sections: [cocktails], items: many(46, 'cocktails', () => ({ description: 'Gin, lemon, sugar' })), portrait: false, look }, split)
  assert.ok(fit.pages.length > 1)
  const counts = fit.pages.map((page) => page.flat().filter((r) => r.type === 'item').length)
  assert.ok(Math.max(...counts) - Math.min(...counts) <= fit.columns + 1, `uneven: ${counts}`)
})

test('more than fits one readable page turns into pages', () => {
  const fit = fitMenuSlide(menu(), { sections: [taps], items: beers(140), portrait: false })
  assert.ok(fit.pages.length > 1)
  assert.ok(fit.font >= MIN_FONT)
})

test('choosing bigger text splits a list that auto kept on one page', () => {
  const ctx = { sections: [taps], items: beers(35), portrait: false }
  const auto = fitMenuSlide(menu(), ctx)
  const bigger = fitMenuSlide(menu({ size: auto.font * 1.5 }), ctx)
  assert.ok(bigger.manual)
  assert.ok(bigger.pages.length > 1)
  assert.ok(bigger.font > auto.font)
  assert.equal(bigger.pages.flat(2).filter((r) => r.type === 'item').length, 35)
})

test('choosing smaller text than auto still fits and never overflows a column', () => {
  const ctx = { sections: [taps], items: beers(12), portrait: false }
  const auto = fitMenuSlide(menu(), ctx)
  const smaller = fitMenuSlide(menu({ size: auto.font * 0.6 }), ctx)
  assert.equal(smaller.pages.length, 1)
  assert.ok(smaller.font < auto.font)
  for (const column of smaller.pages[0]!) assert.ok(column.length <= smaller.rows)
})

test('a heading never sits alone at the foot of a column', () => {
  const sections = [section('a', { position: 0 }), section('b', { position: 1 })]
  const items = [...many(4, 'a'), ...many(4, 'b')]
  const pages = flow(menuRows(sections, items), 6, 4)
  for (const column of pages.flat()) assert.notEqual(column[column.length - 1]!.type, 'header')
})

test('sold-out items are struck or hidden according to the section', () => {
  const struck = section('s', { soldOut: 'strike' })
  const hidden = section('h', { soldOut: 'hide', position: 1 })
  const items = [item('1', 's', { status: 'out' }), item('2', 'h', { status: 'out' }), item('3', 'h', { status: 'off' })]
  const rows = menuRows([struck, hidden], items)
  assert.deepEqual(
    rows.map((r) => (r.type === 'item' ? `${r.item.id}:${r.soldOut}` : r.title)),
    ['s', '1:true'],
  )
})

test('tap lists follow tap numbers', () => {
  const items = [item('c', 'taps', { tap: 12 }), item('a', 'taps', { tap: 2 }), item('b', 'taps', { tap: 7 })]
  const rows = menuRows([taps], items).filter((r) => r.type === 'item')
  assert.deepEqual(
    rows.map((r) => r.item.id),
    ['a', 'b', 'c'],
  )
})

test('photo cards: 30 cocktails fit one landscape page', () => {
  const fit = fitCards(many(30, 'cocktails'), false, 'auto')
  assert.equal(fit.pages.length, 1)
  assert.ok(fit.columns * fit.rowsPerPage >= 30)
})

test('a slide becomes one frame per page, and disabled slides are skipped', () => {
  const ctx = { sections: [taps], items: beers(140), portrait: false }
  const frames = buildFrames([slide('a'), slide('b', { enabled: false, position: 1 }), slide('c', { layout: 'media', position: 2 })], ctx)
  const pages = frames.filter((f) => f.slide.id === 'a')
  assert.ok(pages.length > 1)
  assert.deepEqual(pages.map((f) => f.page), pages.map((_, i) => i))
  assert.equal(frames.filter((f) => f.slide.id === 'b').length, 0)
  assert.equal(frames.filter((f) => f.slide.id === 'c').length, 1)
})

test('a temporary slide leaves when its time is up, and a solo one takes the screen', () => {
  const ctx = { sections: [taps], items: beers(4), portrait: false }
  const normal = slide('menu')
  const photo = slide('photo', { layout: 'media', position: 1, until: 'tonight', expiresAt: 5000 })
  assert.deepEqual(buildFrames([normal, photo], ctx, 1000).map((f) => f.slide.id), ['menu', 'photo'])
  assert.deepEqual(buildFrames([normal, photo], ctx, 6000).map((f) => f.slide.id), ['menu'])
  assert.deepEqual(buildFrames([normal, { ...photo, solo: true }], ctx, 1000).map((f) => f.slide.id), ['photo'])
})

test('pictures: each arrangement keeps the right number of areas', () => {
  assert.equal(slideConfig('pictures', { arrange: 'grid' }).pictures.length, 4)
  assert.equal(slideConfig('pictures', { arrange: 'big-left', pictures: [{ id: 'a', fit: 'contain' }] }).pictures.length, 3)
  assert.equal(slideConfig('menu-media', { pictures: [{}, {}, {}] }).pictures.length, 2)
  assert.deepEqual(slidePictureIds(slide('x', { layout: 'pictures', config: { pictures: [{ id: 'a' }, { id: null }] } })), ['a'])
  assert.equal(designOf(slide('y', { layout: 'menu-media', config: { side: 'left', pictures: [{}, {}] } })).id, 'two-left')
})

test('every layout on offer produces a valid slide', () => {
  assert.ok(DESIGNS.length >= 15)
  assert.equal(new Set(DESIGNS.map((d) => d.id)).size, DESIGNS.length)
  for (const design of DESIGNS) assert.equal(designOf({ layout: design.layout, config: design.config }).id, design.id, design.id)
})

test('designs: fifteen, each with its own fonts and colours, all recolourable', () => {
  assert.equal(TEMPLATES.length, 15)
  assert.equal(new Set(TEMPLATES.map((t) => `${t.background}${t.accent}${t.headFont}`)).size, 15)
  const look = resolveLook({ ...DEFAULT_LOOK, template: 'counter', accent: '#00aa55', headFont: 'bebas' })
  assert.deepEqual([look.accent, look.headFont.id, look.background, look.dark], ['#00aa55', 'bebas', '#ffffff', false])
})

test('an unreadable stored config falls back to defaults', () => {
  assert.deepEqual(slideConfig('menu', { columns: 'lots', size: -4 }), slideConfig('menu', {}))
})

test('beer labels, blank prices, zero and a third serving keep their price keys', () => {
  const section = { ...taps, priceLabels: ['Half', 'Pint', 'Third'], servingNames: { Half: '0.3 L', Pint: '0.5 L' } }
  const beer = item('a', section.id, { servingNames: { Pint: '' }, prices: { Third: 210, Pint: 0, Half: 310 } })
  const prices = (i: typeof beer) => displayedPrices(section, i).map((p) => [p.label, p.amount])
  assert.deepEqual(prices(beer), [['0.3 L', 310], ['', 0]])
  assert.deepEqual(prices({ ...beer, prices: { Third: 210 } }), [['Third', 210]])
})

test('badged beers get enough row tracks, including across page breaks', () => {
  const list = beers(70).map((b, i) => ({ ...b, badgeId: 'badge', badgeSize: i % 2 ? 84 as const : 32 as const, description: 'Citrus and pine', maker: 'Brewery' }))
  const fit = fitMenuSlide(menu(), { sections: [taps], items: list, portrait: false })
  assert.ok(fit.pages.length > 1)
  for (const column of fit.pages.flat()) assert.ok(column.reduce((sum, row) => sum + rowTracks(row, fit.rowHeight), 0) <= fit.rows)
  assert.equal(fit.pages.flat(2).filter((r) => r.type === 'item').length, list.length)
})

test('panels tile every orientation and paginate only selected menu sections', () => {
  for (const shape of PANEL_SHAPES) {
    const rects = panelRects(shape)
    assert.ok(Math.abs(rects.reduce((sum, r) => sum + r.w * r.h, 0) - 1) < .000001)
    for (const [i, a] of rects.entries()) for (const b of rects.slice(i + 1)) {
      assert.ok(a.x + a.w <= b.x || b.x + b.w <= a.x || a.y + a.h <= b.y || b.y + b.h <= a.y)
    }
  }
  const split = slide('s', { layout:'panels', config:{ shape:'big-top', panels:[
    {type:'picture'}, {type:'menu', sections:['taps']}, {type:'menu', sections:['cocktails']},
  ], pictures:[{id:'poster'}] } })
  for (const portrait of [true, false]) {
    const frames = buildFrames([split], { sections:[taps,cocktails], items:[...beers(70),item('c','cocktails')], portrait })
    assert.ok(frames.length > 1)
    const fits = frames[0]!.panels!
    assert.equal(fits[0], null)
    assert.equal(fits[1]!.pages.flat(2).filter((r) => r.type === 'item').length, 70)
    assert.equal(fits[2]!.pages.flat(2).filter((r) => r.type === 'item').length, 1)
    assert.equal(frames.length, fits[1]!.pages.length)
  }
  assert.deepEqual(slidePictureIds(split), ['poster'])
})

test('editing legacy panels retains the menu selection, the picture order and the orientation', () => {
  const legacy = slide('old', {layout:'menu-media', config:{ side:'left', share:40, sections:['taps'], pictures:[{id:'a',fit:'contain'},{id:'b'}] }})
  const wide = editablePanels(legacy, false)
  assert.equal(wide.shape, 'big-right')
  assert.equal(wide.share, 60)
  assert.deepEqual(wide.panels[0]!.sections, ['taps'])
  assert.deepEqual(wide.pictures.map((p) => p.id), [null,'a','b'])
  assert.equal(wide.pictures[1]!.fit, 'contain')
  assert.equal(editablePanels(legacy,true).shape, 'big-bottom')
})
