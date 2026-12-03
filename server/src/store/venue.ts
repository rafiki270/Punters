import { DEFAULT_LOOK, Look, type Venue } from '@punters/shared'
import type { Db, Row } from '../db.ts'
import { notFound } from '../errors.ts'
import { id } from '../ids.ts'

export const parse = <T>(text: unknown, fallback: T): T => {
  try {
    return JSON.parse(String(text)) as T
  } catch {
    return fallback
  }
}

function toVenue(row: Row): Venue {
  const look = Look.safeParse({ ...DEFAULT_LOOK, ...parse<object>(row.look, {}) })
  return {
    id: String(row.id),
    name: String(row.name),
    kind: row.kind as Venue['kind'],
    currency: String(row.currency),
    locale: String(row.locale),
    look: look.success ? look.data : DEFAULT_LOOK,
    ready: row.ready === 1,
  }
}

export function createVenue(db: Db, refs: { orgRef?: string; teamRef?: string } = {}): string {
  const venueId = id('ve')
  db.run(
    'INSERT INTO venue (id, org_ref, team_ref, look, created_at) VALUES (?, ?, ?, ?, ?)',
    venueId,
    refs.orgRef ?? null,
    refs.teamRef ?? null,
    JSON.stringify(DEFAULT_LOOK),
    Date.now(),
  )
  return venueId
}

/** A self-hosted install has exactly one venue, created on first start. */
export function soleVenueId(db: Db): string {
  const row = db.get<{ id: string }>('SELECT id FROM venue ORDER BY created_at LIMIT 1')
  return row?.id ?? createVenue(db)
}

export function getVenue(db: Db, venueId: string): Venue {
  const row = db.get('SELECT * FROM venue WHERE id = ?', venueId)
  if (!row) throw notFound('venue')
  return toVenue(row)
}

export function updateVenue(db: Db, venueId: string, patch: Partial<Omit<Venue, 'id'>>): Venue {
  const current = getVenue(db, venueId)
  const next = { ...current, ...patch, look: { ...current.look, ...(patch.look ?? {}) } }
  db.run(
    'UPDATE venue SET name = ?, kind = ?, currency = ?, locale = ?, look = ?, ready = ? WHERE id = ?',
    next.name,
    next.kind,
    next.currency.toUpperCase(),
    next.locale,
    JSON.stringify(next.look),
    next.ready ? 1 : 0,
    venueId,
  )
  return getVenue(db, venueId)
}

export function getSetting(db: Db, key: string): string | null {
  return db.get<{ value: string }>('SELECT value FROM setting WHERE key = ?', key)?.value ?? null
}

export function setSetting(db: Db, key: string, value: string | null): void {
  if (value === null || value === '') db.run('DELETE FROM setting WHERE key = ?', key)
  else db.run('INSERT INTO setting (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value', key, value)
}
