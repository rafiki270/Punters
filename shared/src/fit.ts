/**
 * The fit engine. A TV never scrolls, so every list has to be laid out to fit
 * the screen it is on: 3 beers or 35, 4 cocktails or 30.
 *
 * Everything is measured on a virtual stage whose short side is 900 units
 * (1600x900 landscape, 900x1600 portrait). The renderer scales those units to
 * the real screen, so a preview and the TV always agree.
 */
import type { Item, Section } from './types.ts'
import type { Size } from './layouts.ts'

export const STAGE_SHORT = 900
export const STAGE_LONG = 1600
/** Outer margin of a slide. */
export const STAGE_PAD = 44
/** Height taken by a slide title. */
export const TITLE_H = 96
/** Smallest name text auto-fit will choose: about 22px on a 1080p TV. */
export const MIN_FONT = 18
/** Biggest name text, so three beers do not become a billboard. */
export const MAX_FONT = 62

export interface Area {
  w: number
  h: number
}

export function stageSize(portrait: boolean): Area {
  return portrait ? { w: STAGE_SHORT, h: STAGE_LONG } : { w: STAGE_LONG, h: STAGE_SHORT }
}

// ---------- Rows ----------

export interface HeaderRow {
  type: 'header'
  sectionId: string
  title: string
  priceLabels: string[]
}
export interface ItemRow {
  type: 'item'
  item: Item
  priceLabels: string[]
  soldOut: boolean
  showTap: boolean
}
export type MenuRow = HeaderRow | ItemRow

export interface MenuFit {
  /** pages -> columns -> rows */
  pages: MenuRow[][][]
  /** Rows sharing one column; each row is 1/rows of the column's height. */
  rows: number
  columns: number
  /** Name text size in stage units. */
  font: number
  twoLine: boolean
  priceColumns: number
  /** The text size "auto" picks for this content. */
  autoFont: number
  /** True when the user's choice is in force rather than auto. */
  manual: boolean
}

export function pickSections(sections: Section[], pick: 'all' | string[]): Section[] {
  const ordered = [...sections].sort((a, b) => a.position - b.position)
  return pick === 'all' ? ordered : ordered.filter((s) => pick.includes(s.id))
}

/** Items of a section that appear on a screen, in display order. */
export function visibleItems(section: Section, items: Item[]): Item[] {
  const mine = items.filter(
    (i) => i.sectionId === section.id && (i.status === 'on' || (i.status === 'out' && section.soldOut === 'strike')),
  )
  if (section.kind === 'tap') {
    return mine.sort((a, b) => (a.tap ?? 9999) - (b.tap ?? 9999) || a.position - b.position)
  }
  return mine.sort((a, b) => a.position - b.position)
}

export function menuRows(sections: Section[], items: Item[]): MenuRow[] {
  const rows: MenuRow[] = []
  for (const section of sections) {
    const list = visibleItems(section, items)
    if (list.length === 0) continue
    rows.push({ type: 'header', sectionId: section.id, title: section.name, priceLabels: section.priceLabels })
    for (const item of list) {
      rows.push({
        type: 'item',
        item,
        priceLabels: section.priceLabels,
        soldOut: item.status === 'out',
        showTap: section.kind === 'tap' && item.tap !== null,
      })
    }
  }
  return rows
}

/**
 * Pour rows into columns of `capacity`, then columns into pages of `columns`.
 * A heading never sits alone at the foot of a column.
 */
export function flow(rows: MenuRow[], capacity: number, columns: number): MenuRow[][][] {
  const cols: MenuRow[][] = []
  let col: MenuRow[] = []
  rows.forEach((row, index) => {
    const next = rows[index + 1]
    const orphan = row.type === 'header' && next?.type === 'item' && col.length === capacity - 1 && capacity > 1
    if (col.length >= capacity || orphan) {
      cols.push(col)
      col = []
    }
    col.push(row)
  })
  if (col.length > 0) cols.push(col)
  const pages: MenuRow[][][] = []
  for (let i = 0; i < cols.length; i += columns) pages.push(cols.slice(i, i + columns))
  return pages
}

interface Metrics {
  twoLine: boolean
  /** Characters a row needs across: name, prices, tap number, photo. */
  chars: number
}

const fontByHeight = (area: Area, rows: number, m: Metrics) => (area.h / rows) * (m.twoLine ? 0.37 : 0.5)
const fontByWidth = (area: Area, columns: number, m: Metrics, gap: number) =>
  (area.w - gap * (columns - 1)) / columns / (0.56 * m.chars)

export interface MenuFitInput {
  rows: MenuRow[]
  area: Area
  size: Size
  columns: 'auto' | 1 | 2 | 3 | 4
  twoLine: boolean
  photos: boolean
}

export const COLUMN_GAP = 56
const MAX_COLUMNS = 4
const MIN_ROWS = 4

export function fitMenu(input: MenuFitInput): MenuFit {
  const { rows, area, twoLine } = input
  const priceColumns = Math.max(1, ...rows.map((r) => r.priceLabels.length))
  const hasTaps = rows.some((r) => r.type === 'item' && r.showTap)
  const m: Metrics = {
    twoLine,
    chars: 20 + priceColumns * 6.5 + (hasTaps ? 3 : 0) + (input.photos ? 3 : 0),
  }
  const font = (r: number, c: number) =>
    Math.min(MAX_FONT, fontByHeight(area, r, m), fontByWidth(area, c, m, COLUMN_GAP))
  const candidates = input.columns === 'auto' ? [1, 2, 3, 4].filter((c) => c <= MAX_COLUMNS) : [input.columns]
  /** Fewest rows per column that hold everything in `c` columns on one page. */
  const rowsNeeded = (c: number): number => {
    let r = Math.max(MIN_ROWS, Math.ceil(rows.length / c))
    while (flow(rows, r, c).length > 1) r += 1
    return r
  }
  /** Most rows per column that stay readable. */
  const maxRows = Math.max(MIN_ROWS, Math.floor((area.h * (twoLine ? 0.37 : 0.5)) / MIN_FONT))
  const readable = (c: number) => fontByWidth(area, c, m, COLUMN_GAP) >= MIN_FONT || c === 1

  // What auto would do: the biggest text that fits one page.
  let best = { c: candidates[0] ?? 1, r: maxRows, f: 0 }
  for (const c of candidates) {
    const r = rowsNeeded(c)
    if (r > maxRows || !readable(c)) continue
    const f = font(r, c)
    if (f > best.f + 0.01) best = { c, r, f }
  }
  if (best.f === 0) {
    // Too much for one readable page: pack pages as full as readability allows.
    const widest = [...candidates].reverse().find(readable) ?? 1
    best = { c: widest, r: maxRows, f: font(maxRows, widest) }
  }
  const autoFont = best.f

  let chosen = best
  const manual = input.size !== 'auto'
  if (input.size !== 'auto') {
    // The user asked for text about this big: as many rows and columns as keep
    // it that size, and as many pages as that takes.
    const want = Math.min(MAX_FONT, Math.max(6, input.size))
    const r = Math.max(1, Math.floor((area.h * (twoLine ? 0.37 : 0.5)) / want))
    const c = [...candidates].reverse().find((n) => fontByWidth(area, n, m, COLUMN_GAP) >= want) ?? candidates[0] ?? 1
    chosen = { c, r, f: font(r, c) }
  }
  const pages = rows.length === 0 ? [] : flow(rows, chosen.r, chosen.c)
  // Fewer columns may be in use than were allowed; size the text for those.
  const columns = Math.max(1, Math.min(chosen.c, pages[0]?.length ?? 1))
  return {
    pages,
    rows: chosen.r,
    columns,
    font: font(chosen.r, columns),
    twoLine,
    priceColumns,
    autoFont,
    manual,
  }
}

// ---------- Photo cards ----------

export interface CardsFit {
  pages: Item[][]
  columns: number
  rowsPerPage: number
  autoColumns: number
  manual: boolean
}

const CARD_ROWS = {
  landscape: { 2: 1, 3: 2, 4: 2, 5: 3, 6: 3, 7: 4, 8: 4 } as Record<number, number>,
  portrait: { 1: 2, 2: 3, 3: 5, 4: 6, 5: 8 } as Record<number, number>,
}

export function fitCards(items: Item[], portrait: boolean, size: Size): CardsFit {
  const table = portrait ? CARD_ROWS.portrait : CARD_ROWS.landscape
  const options = Object.keys(table).map(Number)
  const largest = options[options.length - 1] ?? 4
  const smallest = options[0] ?? 2
  const autoColumns = options.find((c) => c * (table[c] ?? 1) >= items.length) ?? largest
  const manual = size !== 'auto'
  const columns = manual ? Math.min(largest, Math.max(smallest, size as number)) : autoColumns
  const perPage = columns * (table[columns] ?? 1)
  const pages: Item[][] = []
  for (let i = 0; i < items.length; i += perPage) pages.push(items.slice(i, i + perPage))
  return { pages, columns, rowsPerPage: table[columns] ?? 1, autoColumns, manual }
}
