import { type Item, type ItemStatus, SECTION_KIND_INFO, type Section, type SectionKind } from '@punters/shared'
import type { Db, Row } from '../db.ts'
import { UserError, notFound } from '../errors.ts'
import { id } from '../ids.ts'
import { parse } from './venue.ts'

const toSection = (row: Row): Section => ({
  id: String(row.id),
  name: String(row.name),
  kind: row.kind as SectionKind,
  position: Number(row.position),
  servingNames: parse(row.serving_names, {}),
  priceLabels: parse<string[]>(row.price_labels, []),
  defaultPrices: parse<Record<string, number>>(row.default_prices, {}),
  soldOut: row.sold_out === 'hide' ? 'hide' : 'strike',
  taps: Number(row.taps),
})

const toItem = (row: Row): Item => ({
  id: String(row.id),
  sectionId: String(row.section_id),
  name: String(row.name),
  maker: String(row.maker),
  style: String(row.style),
  abv: row.abv === null ? null : Number(row.abv),
  origin: String(row.origin),
  description: String(row.description),
  prices: parse<Record<string, number>>(row.prices, {}),
  servingNames: parse(row.serving_names, {}),
  badgeId: row.badge_id === null ? null : String(row.badge_id),
  badgeSize: Number(row.badge_size) as Item['badgeSize'],
  imageId: row.image_id === null ? null : String(row.image_id),
  tags: parse<Item['tags']>(row.tags, []),
  color: row.color === null ? null : String(row.color),
  tap: row.tap === null ? null : Number(row.tap),
  status: row.status as ItemStatus,
  position: Number(row.position),
})

export const listSections = (db: Db, venueId: string): Section[] =>
  db.all('SELECT * FROM section WHERE venue_id = ? ORDER BY position, name', venueId).map(toSection)

export const listItems = (db: Db, venueId: string): Item[] =>
  db.all('SELECT * FROM item WHERE venue_id = ? ORDER BY position, name', venueId).map(toItem)

export function getSection(db: Db, venueId: string, sectionId: string): Section {
  const row = db.get('SELECT * FROM section WHERE id = ? AND venue_id = ?', sectionId, venueId)
  if (!row) throw notFound('section')
  return toSection(row)
}

export function getItem(db: Db, venueId: string, itemId: string): Item {
  const row = db.get('SELECT * FROM item WHERE id = ? AND venue_id = ?', itemId, venueId)
  if (!row) throw notFound('item')
  return toItem(row)
}

export function addSection(db: Db, venueId: string, input: { name: string; kind: SectionKind; taps?: number }): Section {
  const info = SECTION_KIND_INFO[input.kind]
  const sectionId = id('se')
  const next = db.get<{ n: number }>('SELECT COALESCE(MAX(position), -1) + 1 AS n FROM section WHERE venue_id = ?', venueId)
  db.run(
    'INSERT INTO section (id, venue_id, name, kind, position, price_labels, taps) VALUES (?, ?, ?, ?, ?, ?, ?)',
    sectionId,
    venueId,
    input.name.trim() || info.suggest,
    input.kind,
    next?.n ?? 0,
    JSON.stringify(info.priceLabels),
    info.usesTaps ? (input.taps ?? 8) : 0,
  )
  return getSection(db, venueId, sectionId)
}

export function updateSection(db: Db, venueId: string, sectionId: string, patch: Partial<Omit<Section, 'id'>>): Section {
  const current = getSection(db, venueId, sectionId)
  const next = { ...current, ...patch }
  db.tx(() => {
    db.run(
      'UPDATE section SET name = ?, kind = ?, price_labels = ?, default_prices = ?, sold_out = ?, taps = ?, serving_names = ? WHERE id = ?',
      next.name.trim() || current.name,
      next.kind,
      JSON.stringify(next.priceLabels),
      JSON.stringify(next.defaultPrices),
      next.soldOut,
      next.taps,
      JSON.stringify(next.servingNames ?? {}),
      sectionId,
    )
    // Fewer taps: whatever was on the removed taps goes back to the library.
    if (next.taps < current.taps) {
      for (const item of listItems(db, venueId).filter((i) => i.sectionId === sectionId && i.tap !== null && i.tap > next.taps)) {
        untap(db, venueId, item, 'cleared')
      }
    }
  })
  return getSection(db, venueId, sectionId)
}

export function deleteSection(db: Db, venueId: string, sectionId: string): void {
  getSection(db, venueId, sectionId)
  db.run('DELETE FROM section WHERE id = ? AND venue_id = ?', sectionId, venueId)
}

/** Writes positions 0..n in the order given. Ids from other venues are ignored. */
export function reorder(db: Db, table: 'section' | 'item' | 'slide' | 'screen', venueId: string, ids: string[]): void {
  db.tx(() => ids.forEach((rowId, index) => db.run(`UPDATE ${table} SET position = ? WHERE id = ? AND venue_id = ?`, index, rowId, venueId)))
}

export type ItemInput = Partial<Omit<Item, 'id' | 'sectionId' | 'position'>> & { name: string }

function checkBadge(db: Db, venueId: string, badgeId: string | null | undefined) {
  if (badgeId && !db.get("SELECT id FROM media WHERE id = ? AND venue_id = ? AND kind = 'image'", badgeId, venueId)) {
    throw new UserError('Choose a picture from this venue for the beer badge.')
  }
}

export function addItem(db: Db, venueId: string, sectionId: string, input: ItemInput): Item {
  const section = getSection(db, venueId, sectionId)
  checkBadge(db, venueId, input.badgeId)
  const name = input.name.trim()
  if (!name) throw new UserError('Give the item a name.')
  const itemId = id('it')
  const now = Date.now()
  const next = db.get<{ n: number }>('SELECT COALESCE(MAX(position), -1) + 1 AS n FROM item WHERE section_id = ?', sectionId)
  db.run(
    `INSERT INTO item (id, venue_id, section_id, name, maker, style, abv, origin, description, prices, image_id, tags, color, tap, status, position, created_at, updated_at, badge_id, badge_size, serving_names)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, ?, ?, ?, ?, ?, ?, ?)`,
    itemId,
    venueId,
    sectionId,
    name,
    input.maker ?? '',
    input.style ?? '',
    input.abv ?? null,
    input.origin ?? '',
    input.description ?? '',
    JSON.stringify(input.prices ?? section.defaultPrices),
    input.imageId ?? null,
    JSON.stringify(input.tags ?? []),
    input.color ?? null,
    // In a tap section a new beer waits in the library until it is put on a tap.
    input.status ?? (section.kind === 'tap' ? 'off' : 'on'),
    next?.n ?? 0,
    now,
    now,
    input.badgeId ?? null,
    input.badgeSize ?? 56,
    JSON.stringify(input.servingNames ?? {}),
  )
  return getItem(db, venueId, itemId)
}

export function updateItem(db: Db, venueId: string, itemId: string, patch: Partial<Omit<Item, 'id'>>): Item {
  checkBadge(db, venueId, patch.badgeId)
  const current = getItem(db, venueId, itemId)
  const next = { ...current, ...patch }
  if (patch.sectionId && patch.sectionId !== current.sectionId) {
    getSection(db, venueId, patch.sectionId)
    next.tap = null
  }
  db.run(
    `UPDATE item SET section_id = ?, name = ?, maker = ?, style = ?, abv = ?, origin = ?, description = ?, prices = ?,
       badge_id = ?, badge_size = ?, serving_names = ?, image_id = ?, tags = ?, color = ?, tap = ?, status = ?, updated_at = ? WHERE id = ?`,
    next.sectionId,
    next.name.trim() || current.name,
    next.maker,
    next.style,
    next.abv,
    next.origin,
    next.description,
    JSON.stringify(next.prices),
    next.badgeId ?? null,
    next.badgeSize ?? 56,
    JSON.stringify(next.servingNames ?? {}),
    next.imageId,
    JSON.stringify(next.tags),
    next.color,
    next.tap,
    next.status,
    Date.now(),
    itemId,
  )
  if (patch.status && patch.status !== current.status) logEvent(db, venueId, next, statusEvent(patch.status))
  return getItem(db, venueId, itemId)
}

export function deleteItem(db: Db, venueId: string, itemId: string): void {
  getItem(db, venueId, itemId)
  db.run('DELETE FROM item WHERE id = ? AND venue_id = ?', itemId, venueId)
}

// ---------- Taps ----------

const statusEvent = (status: ItemStatus) => (status === 'out' ? 'sold-out' : status === 'on' ? 'back-on' : 'taken-off')

function logEvent(db: Db, venueId: string, item: Item, type: string): void {
  db.run(
    'INSERT INTO item_event (venue_id, section_id, item_id, item_name, type, tap, at) VALUES (?, ?, ?, ?, ?, ?, ?)',
    venueId,
    item.sectionId,
    item.id,
    item.name,
    type,
    item.tap,
    Date.now(),
  )
}

function untap(db: Db, venueId: string, item: Item, reason: 'cleared' | 'replaced'): void {
  logEvent(db, venueId, item, reason)
  db.run("UPDATE item SET tap = NULL, status = 'off', updated_at = ? WHERE id = ?", Date.now(), item.id)
}

/**
 * Puts a beer on a tap. Whatever was on that tap goes back to the library, and
 * the beer leaves any tap it was on before. This is the "any beer on any tap"
 * move: one call, nothing to tidy up first.
 */
export function assignTap(db: Db, venueId: string, sectionId: string, tap: number, itemId: string): Item {
  const section = getSection(db, venueId, sectionId)
  if (tap < 1 || tap > section.taps) throw new UserError(`${section.name} has taps 1 to ${section.taps}.`)
  const item = getItem(db, venueId, itemId)
  if (item.sectionId !== sectionId) throw new UserError('That item is in a different section.')
  db.tx(() => {
    const occupant = listItems(db, venueId).find((i) => i.sectionId === sectionId && i.tap === tap && i.id !== itemId)
    if (occupant) untap(db, venueId, occupant, 'replaced')
    db.run("UPDATE item SET tap = ?, status = 'on', updated_at = ? WHERE id = ?", tap, Date.now(), itemId)
    logEvent(db, venueId, { ...item, tap }, 'tapped')
  })
  return getItem(db, venueId, itemId)
}

export function clearTap(db: Db, venueId: string, sectionId: string, tap: number): void {
  const occupant = listItems(db, venueId).find((i) => i.sectionId === sectionId && i.tap === tap)
  if (occupant) db.tx(() => untap(db, venueId, occupant, 'cleared'))
}

export interface TapEvent {
  itemId: string
  itemName: string
  type: string
  tap: number | null
  at: number
}

export function history(db: Db, venueId: string, filter: { sectionId?: string; tap?: number; limit?: number }): TapEvent[] {
  const rows = db.all(
    `SELECT * FROM item_event WHERE venue_id = ? AND (? IS NULL OR section_id = ?) AND (? IS NULL OR tap = ?)
     ORDER BY at DESC, id DESC LIMIT ?`,
    venueId,
    filter.sectionId ?? null,
    filter.sectionId ?? null,
    filter.tap ?? null,
    filter.tap ?? null,
    filter.limit ?? 100,
  )
  return rows.map((r) => ({
    itemId: String(r.item_id),
    itemName: String(r.item_name),
    type: String(r.type),
    tap: r.tap === null ? null : Number(r.tap),
    at: Number(r.at),
  }))
}
