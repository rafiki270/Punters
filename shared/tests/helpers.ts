import type { Item, Section, Slide } from '../src/index.ts'

export function section(id: string, over: Partial<Section> = {}): Section {
  return { id, name: id, kind: 'other', position: 0, priceLabels: [], defaultPrices: {}, soldOut: 'strike', taps: 0, ...over }
}

export function item(id: string, sectionId: string, over: Partial<Item> = {}): Item {
  return {
    id,
    sectionId,
    name: `Item ${id}`,
    maker: '',
    style: '',
    abv: null,
    origin: '',
    description: '',
    prices: { '': 500 },
    imageId: null,
    tags: [],
    color: null,
    tap: null,
    status: 'on',
    position: 0,
    ...over,
  }
}

export function many(count: number, sectionId: string, over: (n: number) => Partial<Item> = () => ({})): Item[] {
  return Array.from({ length: count }, (_, n) => item(`${sectionId}-${n + 1}`, sectionId, { position: n, ...over(n) }))
}

export function slide(id: string, over: Partial<Slide> = {}): Slide {
  return { id, playlistId: 'p', position: 0, layout: 'menu', config: {}, durationSec: 20, enabled: true, until: null, expiresAt: null, solo: false, ...over }
}
