/**
 * The fit engine. A TV never scrolls, so every list has to be laid out to fit
 * the screen it is on: 3 beers or 35, 4 cocktails or 30.
 *
 * Everything is measured on a virtual stage whose short side is 900 units
 * (1600x900 landscape, 900x1600 portrait). The renderer scales those units to
 * the real screen, so a preview and the TV always agree.
 */
import { displayedPrices } from './servings.ts'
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
  beerPrices?: ReturnType<typeof displayedPrices>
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
  /** Rows left empty at the top of each column, where the logo sits. */
  blocked: number[]
  /** Height of one row in stage units. */
  rowHeight: number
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
    rows.push({ type: 'header', sectionId: section.id, title: section.name, priceLabels: section.kind === 'tap' ? [] : section.priceLabels })
    for (const item of list) {
      rows.push({
        type: 'item',
        item,
        priceLabels: section.kind === 'tap' ? section.priceLabels.slice(0, 2) : section.priceLabels,
        beerPrices: section.kind === 'tap' ? displayedPrices(section, item) : undefined,
        soldOut: item.status === 'out',
        showTap: section.kind === 'tap' && item.tap !== null,
      })
    }
  }
  return rows
}

/**
 * A logo in a top corner covers the head of the column beneath it. Only that
 * column gives up rows; the others use the full height.
 */
export interface Corner {
  at: 'left' | 'center' | 'right'
  /** Height the logo takes out of the top of the list area, in stage units. */
  height: number
}

/** Rows lost at the top of each column of a page that is `columns` wide. */
export function blockedRows(corner: Corner | undefined, columns: number, rowHeight: number, capacity: number): number[] {
  const blocked = Array.from({ length: columns }, () => 0)
  if (!corner || corner.height <= 0) return blocked
  const rows = Math.min(capacity - 1, Math.ceil(corner.height / rowHeight))
  if (corner.at === 'left') blocked[0] = rows
  else if (corner.at === 'right') blocked[columns - 1] = rows
  else if (columns % 2 === 1) blocked[(columns - 1) / 2] = rows
  else {
    blocked[columns / 2 - 1] = rows
    blocked[columns / 2] = rows
  }
  return blocked
}

/**
 * Pour rows into columns of `capacity`, then columns into pages of `columns`.
 * A heading never sits alone at the foot of a column. `blocked[i]` rows are
 * left empty at the top of column `i` of every page.
 */
export function rowTracks(row: MenuRow, rowHeight: number): number {
  if (row.type !== 'item' || !row.beerPrices || !row.item.badgeId) return 1
  return Math.max(1, Math.ceil(((row.item.badgeSize ?? 56) + 6) / rowHeight))
}

export function flow(rows: MenuRow[], capacity: number, columns: number, blocked: number[] = [], rowHeight = Infinity): MenuRow[][][] {
  const cols: MenuRow[][] = []
  let col: MenuRow[] = []
  let used = 0
  const room = () => Math.max(1, capacity - (blocked[cols.length % columns] ?? 0))
  rows.forEach((row, index) => {
    const next = rows[index + 1]
    const tracks = rowTracks(row, rowHeight)
    const orphan = row.type === 'header' && next?.type === 'item' && used + 1 + rowTracks(next, rowHeight) > room()
    if (col.length && (used + tracks > room() || orphan)) {
      cols.push(col)
      col = []
      used = 0
    }
    used += Math.min(room(), tracks)
    col.push(row)
  })
  if (col.length > 0) cols.push(col)
  const pages: MenuRow[][][] = []
  for (let i = 0; i < cols.length; i += columns) pages.push(cols.slice(i, i + columns))
  return pages
}

interface Metrics {
  heightFactor: number
  badgeWidth: number
  /** Characters a row needs across: name, prices, tap number, photo. */
  chars: number
}

const fontByHeight = (area: Area, rows: number, m: Metrics) => (area.h / rows) * m.heightFactor
const fontByWidth = (area: Area, columns: number, m: Metrics, gap: number) =>
  ((area.w - gap * (columns - 1)) / columns - m.badgeWidth) / (0.56 * m.chars)

export interface MenuFitInput {
  rows: MenuRow[]
  area: Area
  size: Size
  columns: 'auto' | 1 | 2 | 3 | 4
  twoLine: boolean
  photos: boolean
  corner?: Corner
}

export const COLUMN_GAP = 56
const MAX_COLUMNS = 4
const MIN_ROWS = 4

export function fitMenu(input: MenuFitInput): MenuFit {
  const { rows, area, twoLine, corner } = input
  const priceColumns = Math.max(1, ...rows.map((r) => r.type === 'item' && r.beerPrices ? r.beerPrices.length : r.priceLabels.length))
  const hasTaps = rows.some((r) => r.type === 'item' && r.showTap)
  const threeLines = twoLine && rows.some((r) => r.type === 'item' && r.beerPrices && r.item.description && (r.item.maker || r.item.style || r.item.abv !== null || r.item.origin))
  const badgeWidth = Math.max(0, ...rows.map((r) => r.type === 'item' && r.beerPrices && r.item.badgeId ? (r.item.badgeSize ?? 56) + 6 : 0))
  const heightFactor = threeLines ? 0.28 : twoLine ? 0.37 : 0.5
  const m: Metrics = {
    heightFactor, badgeWidth,
    chars: 20 + priceColumns * 6.5 + (hasTaps ? 3 : 0) + (input.photos ? 3 : 0),
  }
  const font = (r: number, c: number) =>
    Math.max(6, Math.min(MAX_FONT, fontByHeight(area, r, m), fontByWidth(area, c, m, COLUMN_GAP)))
  const lay = (r: number, c: number) => flow(rows, r, c, blockedRows(corner, c, area.h / r, r), area.h / r)
  const candidates = input.columns === 'auto' ? [1, 2, 3, 4].filter((c) => c <= MAX_COLUMNS) : [input.columns]
  /** Most rows per column that stay readable. */
  const maxRows = Math.max(MIN_ROWS, Math.floor((area.h * heightFactor) / MIN_FONT))
  /** Fewest rows per column that hold everything in `c` columns on one page. */
  const rowsNeeded = (c: number): number => {
    let r = Math.max(MIN_ROWS, Math.ceil(rows.length / c))
    while (r <= maxRows && lay(r, c).length > 1) r += 1
    return r
  }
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
    // Too much for one readable page: as few pages as readability allows, then
    // share the rows evenly between them rather than leaving a stub at the end.
    const c = [...candidates].reverse().find(readable) ?? 1
    let r = maxRows
    const pageCount = lay(r, c).length
    while (r > MIN_ROWS && lay(r - 1, c).length === pageCount) r -= 1
    best = { c, r, f: font(r, c) }
  }
  const autoFont = best.f

  let chosen = best
  const manual = input.size !== 'auto'
  if (input.size !== 'auto') {
    // The user asked for text about this big: as many rows and columns as keep
    // it that size, and as many pages as that takes.
    const want = Math.min(MAX_FONT, Math.max(6, input.size))
    const r = Math.max(1, Math.floor((area.h * heightFactor) / want))
    const c = [...candidates].reverse().find((n) => fontByWidth(area, n, m, COLUMN_GAP) >= want) ?? candidates[0] ?? 1
    chosen = { c, r, f: font(r, c) }
  }
  // Fewer columns may be in use than were allowed. Lay out again for those, so
  // the logo's corner and the text size belong to the columns actually drawn.
  let columns = chosen.c
  let pages = rows.length === 0 ? [] : lay(chosen.r, columns)
  for (let guard = 0; guard < 4; guard++) {
    const used = Math.max(1, Math.min(columns, pages[0]?.length ?? 1))
    if (used === columns) break
    columns = used
    pages = lay(chosen.r, columns)
  }
  return {
    pages,
    rows: chosen.r,
    columns,
    blocked: blockedRows(corner, columns, area.h / chosen.r, chosen.r),
    rowHeight: area.h / chosen.r,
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
