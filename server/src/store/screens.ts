import { LAYOUT_SCHEMAS, type LayoutId, type Playlist, type Screen, type Slide, type WaitingTv, slideConfig } from '@punters/shared'
import type { Db, Row } from '../db.ts'
import { UserError, notFound } from '../errors.ts'
import { id, pairingCode, secret } from '../ids.ts'
import { parse } from './venue.ts'

/** Whether a TV (by device id) has a live connection right now. */
export type Online = (deviceId: string) => boolean

const SCREEN_COLUMNS = `screen.*, device.last_seen_at AS seen_at`
const SCREEN_FROM = `screen LEFT JOIN device ON device.id = screen.device_id`

const toScreen = (row: Row, online: Online): Screen => ({
  id: String(row.id),
  name: String(row.name),
  position: Number(row.position),
  paired: row.device_id !== null,
  online: row.device_id !== null && online(String(row.device_id)),
  width: Number(row.width),
  height: Number(row.height),
  rotation: ([0, 90, 180, 270].includes(Number(row.rotation)) ? Number(row.rotation) : 0) as Screen['rotation'],
  playlistId: row.playlist_id === null ? null : String(row.playlist_id),
  lastSeenAt: row.seen_at === null || row.seen_at === undefined ? null : Number(row.seen_at),
})

const toPlaylist = (row: Row): Playlist => ({
  id: String(row.id),
  mode: row.mode === 'spread' ? 'spread' : 'mirror',
  epochMs: Number(row.epoch_ms),
  pausedAtMs: row.paused_at_ms === null ? null : Number(row.paused_at_ms),
})

const toSlide = (row: Row): Slide => ({
  id: String(row.id),
  playlistId: String(row.playlist_id),
  position: Number(row.position),
  layout: row.layout as LayoutId,
  config: parse<Record<string, unknown>>(row.config, {}),
  durationSec: Number(row.duration_sec),
  enabled: row.enabled === 1,
  until: row.until === 'next' || row.until === 'tonight' ? row.until : null,
  expiresAt: row.expires_at === null ? null : Number(row.expires_at),
  solo: row.solo === 1,
})

// ---------- TVs ----------

export interface Hello {
  key?: string
  hardware: string
  output: number
  width: number
  height: number
}

/** A TV as the server knows it: its identity and the screen it is paired to, if any. */
export interface Device {
  id: string
  key: string
  code: string
  width: number
  height: number
  screenId: string | null
  venueId: string | null
}

function toDevice(db: Db, row: Row): Device {
  const screen = db.get<{ id: string; venue_id: string }>('SELECT id, venue_id FROM screen WHERE device_id = ?', String(row.id))
  return {
    id: String(row.id),
    key: String(row.key),
    code: String(row.code),
    width: Number(row.width),
    height: Number(row.height),
    screenId: screen?.id ?? null,
    venueId: screen?.venue_id ?? null,
  }
}

function freshCode(db: Db): string {
  let code = pairingCode()
  while (db.get('SELECT 1 FROM device WHERE code = ?', code)) code = pairingCode()
  return code
}

/**
 * Called by a TV when it starts. A TV we know reports in; a TV we have never
 * seen gets an identity and a pairing code, and waits to be added.
 */
export function hello(db: Db, input: Hello): Device {
  const now = Date.now()
  const known = input.key ? db.get('SELECT * FROM device WHERE key = ?', input.key) : undefined
  if (known) {
    const deviceId = String(known.id)
    db.run('UPDATE device SET width = ?, height = ?, hardware = ?, output = ?, last_seen_at = ? WHERE id = ?', input.width, input.height, input.hardware, input.output, now, deviceId)
    // The screen takes the real TV's size, so previews match what is on the wall.
    db.run('UPDATE screen SET width = ?, height = ? WHERE device_id = ?', input.width, input.height, deviceId)
    return deviceByKey(db, String(known.key))!
  }
  const key = secret()
  db.run(
    'INSERT INTO device (id, key, code, hardware, output, width, height, last_seen_at, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
    id('tv'),
    key,
    freshCode(db),
    input.hardware,
    input.output,
    input.width,
    input.height,
    now,
    now,
  )
  return deviceByKey(db, key)!
}

export function deviceByKey(db: Db, key: string): Device | undefined {
  const row = db.get('SELECT * FROM device WHERE key = ?', key)
  return row ? toDevice(db, row) : undefined
}

export const touch = (db: Db, deviceId: string) => db.run('UPDATE device SET last_seen_at = ? WHERE id = ?', Date.now(), deviceId)

/** TVs showing a code right now. Only connected ones: a tab closed long ago is not a TV. */
export function listWaiting(db: Db, online: Online): WaitingTv[] {
  return db
    .all('SELECT * FROM device WHERE id NOT IN (SELECT device_id FROM screen WHERE device_id IS NOT NULL) ORDER BY created_at')
    .filter((r) => online(String(r.id)))
    .map((r) => ({ id: String(r.id), code: String(r.code), width: Number(r.width), height: Number(r.height) }))
}

/**
 * Forgets TVs that were never added and have gone away: a browser tab opened
 * once, a TV that was replaced. Paired TVs are never forgotten.
 */
export function pruneWaiting(db: Db, online: Online): void {
  const unpaired = 'id NOT IN (SELECT device_id FROM screen WHERE device_id IS NOT NULL)'
  const weekAgo = Date.now() - 7 * 24 * 3600 * 1000
  db.run(`DELETE FROM device WHERE ${unpaired} AND COALESCE(last_seen_at, created_at) < ?`, weekAgo)
  // A hard ceiling, so nobody can fill the database by opening the TV address in a loop.
  const rows = db.all<{ id: string }>(`SELECT id FROM device WHERE ${unpaired} ORDER BY COALESCE(last_seen_at, created_at) DESC LIMIT -1 OFFSET 500`)
  for (const row of rows) if (!online(row.id)) db.run('DELETE FROM device WHERE id = ?', row.id)
}

/** Reads a typed code however it was typed: "k7qm-2xhp", "K7QM 2XHP". */
export const normaliseCode = (code: string) => code.toUpperCase().replace(/[^A-Z0-9]/g, '')

function findWaiting(db: Db, by: { tvId?: string; code?: string }): Row {
  const unpaired = 'id NOT IN (SELECT device_id FROM screen WHERE device_id IS NOT NULL)'
  const row = by.tvId
    ? db.get(`SELECT * FROM device WHERE id = ? AND ${unpaired}`, by.tvId)
    : db.get(`SELECT * FROM device WHERE code = ? AND ${unpaired}`, normaliseCode(by.code ?? ''))
  if (!row) throw new UserError('No TV is showing that code. Check the letters on the TV and try again.', 404)
  return row
}

// ---------- Screens ----------

export const listScreens = (db: Db, venueId: string, online: Online): Screen[] =>
  db.all(`SELECT ${SCREEN_COLUMNS} FROM ${SCREEN_FROM} WHERE screen.venue_id = ? ORDER BY screen.position, screen.created_at`, venueId).map((r) => toScreen(r, online))

export function getScreen(db: Db, venueId: string, screenId: string, online: Online): Screen {
  const row = db.get(`SELECT ${SCREEN_COLUMNS} FROM ${SCREEN_FROM} WHERE screen.id = ? AND screen.venue_id = ?`, screenId, venueId)
  if (!row) throw notFound('screen')
  return toScreen(row, online)
}

export const deviceOfScreen = (db: Db, screenId: string): string | null =>
  db.get<{ device_id: string | null }>('SELECT device_id FROM screen WHERE id = ?', screenId)?.device_id ?? null

/**
 * Adds a screen to the wall with a first slide: the whole menu. With no TV yet
 * it is a planned screen, there to be set up and previewed.
 */
export function createScreen(db: Db, venueId: string, input: { name?: string; portrait?: boolean }, online: Online): Screen {
  const screenId = id('sc')
  db.tx(() => {
    const count = db.get<{ n: number }>('SELECT COUNT(*) AS n FROM screen WHERE venue_id = ?', venueId)?.n ?? 0
    const playlistId = createPlaylist(db, venueId)
    addSlide(db, venueId, playlistId, 'menu', {})
    db.run(
      'INSERT INTO screen (id, venue_id, name, position, width, height, playlist_id, own_playlist_id, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
      screenId,
      venueId,
      (input.name ?? '').trim().slice(0, 60) || `Screen ${count + 1}`,
      count,
      input.portrait ? 1080 : 1920,
      input.portrait ? 1920 : 1080,
      playlistId,
      playlistId,
      Date.now(),
    )
  })
  return getScreen(db, venueId, screenId, online)
}

/**
 * Pairs a waiting TV, found by the code it shows, to a screen. Without a
 * screen to pair to, a new one is made for it.
 */
export function pair(db: Db, venueId: string, by: { tvId?: string; code?: string }, screenId: string | undefined, online: Online): Screen {
  return db.tx(() => {
    const tv = findWaiting(db, by)
    const target = screenId ? getScreen(db, venueId, screenId, online) : createScreen(db, venueId, {}, online)
    if (target.paired) throw new UserError('That screen already has a TV. Release it first, or add the TV as a new screen.')
    db.run('UPDATE screen SET device_id = ?, width = ?, height = ? WHERE id = ?', String(tv.id), Number(tv.width), Number(tv.height), target.id)
    return getScreen(db, venueId, target.id, online)
  })
}

/** Unpairs the TV. The screen and its slides stay; the TV shows a new code. */
export function release(db: Db, venueId: string, screenId: string, online: Online): string | null {
  getScreen(db, venueId, screenId, online)
  const deviceId = deviceOfScreen(db, screenId)
  if (!deviceId) return null
  db.tx(() => {
    db.run('UPDATE screen SET device_id = NULL WHERE id = ?', screenId)
    db.run('UPDATE device SET code = ? WHERE id = ?', freshCode(db), deviceId)
  })
  return deviceId
}

export function updateScreen(
  db: Db,
  venueId: string,
  screenId: string,
  patch: { name?: string; rotation?: number; portrait?: boolean },
  online: Online,
): Screen {
  const current = getScreen(db, venueId, screenId, online)
  let { width, height } = current
  // A planned screen has no TV to report its shape, so the user says.
  if (patch.portrait !== undefined && !current.paired && patch.portrait !== height > width) [width, height] = [height, width]
  db.run(
    'UPDATE screen SET name = ?, rotation = ?, width = ?, height = ? WHERE id = ?',
    (patch.name ?? current.name).trim().slice(0, 60) || current.name,
    patch.rotation ?? current.rotation,
    width,
    height,
    screenId,
  )
  return getScreen(db, venueId, screenId, online)
}

const ownPlaylist = (db: Db, screenId: string): string | null =>
  db.get<{ own_playlist_id: string | null }>('SELECT own_playlist_id FROM screen WHERE id = ?', screenId)?.own_playlist_id ?? null

/** Takes a screen off the wall. Its TV, if any, goes back to showing a code. */
export function removeScreen(db: Db, venueId: string, screenId: string, online: Online): string | null {
  getScreen(db, venueId, screenId, online)
  return db.tx(() => {
    const deviceId = release(db, venueId, screenId, online)
    const own = ownPlaylist(db, screenId)
    db.run('DELETE FROM screen WHERE id = ?', screenId)
    if (own) {
      // Other screens may be showing this one's slides. The first of them takes
      // the slides over as its own; with nobody showing them, they go.
      const heir = db.get<{ id: string; own_playlist_id: string | null }>('SELECT id, own_playlist_id FROM screen WHERE playlist_id = ? ORDER BY position LIMIT 1', own)
      if (heir) {
        db.run('UPDATE screen SET own_playlist_id = ? WHERE id = ?', own, heir.id)
        if (heir.own_playlist_id && heir.own_playlist_id !== own) db.run('DELETE FROM playlist WHERE id = ?', heir.own_playlist_id)
      } else db.run('DELETE FROM playlist WHERE id = ? AND venue_id = ?', own, venueId)
    }
    listScreens(db, venueId, online).forEach((s, index) => db.run('UPDATE screen SET position = ? WHERE id = ?', index, s.id))
    return deviceId
  })
}

// ---------- Playlists ----------

export const listPlaylists = (db: Db, venueId: string): Playlist[] =>
  db.all('SELECT * FROM playlist WHERE venue_id = ?', venueId).map(toPlaylist)

export function getPlaylist(db: Db, venueId: string, playlistId: string): Playlist {
  const row = db.get('SELECT * FROM playlist WHERE id = ? AND venue_id = ?', playlistId, venueId)
  if (!row) throw notFound('playlist')
  return toPlaylist(row)
}

function createPlaylist(db: Db, venueId: string, mode: Playlist['mode'] = 'mirror'): string {
  const playlistId = id('pl')
  db.run('INSERT INTO playlist (id, venue_id, mode, epoch_ms) VALUES (?, ?, ?, ?)', playlistId, venueId, mode, Date.now())
  return playlistId
}

export function updatePlaylist(db: Db, venueId: string, playlistId: string, patch: Partial<Omit<Playlist, 'id'>>): Playlist {
  const next = { ...getPlaylist(db, venueId, playlistId), ...patch }
  db.run('UPDATE playlist SET mode = ?, epoch_ms = ?, paused_at_ms = ? WHERE id = ?', next.mode, next.epochMs, next.pausedAtMs, playlistId)
  return getPlaylist(db, venueId, playlistId)
}

/**
 * Makes `screenId` show the same slides as `toScreenId`. Its own slides are
 * kept, untouched, and come back when the two are separated.
 */
export function link(db: Db, venueId: string, screenId: string, toScreenId: string, mode: Playlist['mode'], online: Online): void {
  if (screenId === toScreenId) throw new UserError('Pick a different screen to share slides with.')
  getScreen(db, venueId, screenId, online)
  const target = getScreen(db, venueId, toScreenId, online)
  if (!target.playlistId) throw new UserError('That screen has no slides to share yet.')
  db.tx(() => {
    db.run('UPDATE screen SET playlist_id = ? WHERE id = ?', target.playlistId, screenId)
    db.run('UPDATE playlist SET mode = ? WHERE id = ?', mode, target.playlistId)
  })
}

/** Stops a screen showing another screen's slides. It goes back to its own. */
export function unlink(db: Db, venueId: string, screenId: string, online: Online): void {
  const screen = getScreen(db, venueId, screenId, online)
  const own = ownPlaylist(db, screenId)
  if (own && own !== screen.playlistId) {
    db.run('UPDATE screen SET playlist_id = ? WHERE id = ?', own, screenId)
    return
  }
  // The others are showing this screen's slides: it keeps them, and each of
  // the others goes back to its own.
  db.run('UPDATE screen SET playlist_id = own_playlist_id WHERE playlist_id = ? AND id != ? AND own_playlist_id IS NOT NULL', screen.playlistId, screenId)
}

// ---------- Slides ----------

export const listSlides = (db: Db, venueId: string): Slide[] =>
  db.all('SELECT * FROM slide WHERE venue_id = ? ORDER BY position', venueId).map(toSlide)

export function getSlide(db: Db, venueId: string, slideId: string): Slide {
  const row = db.get('SELECT * FROM slide WHERE id = ? AND venue_id = ?', slideId, venueId)
  if (!row) throw notFound('slide')
  return toSlide(row)
}

function insertSlide(db: Db, venueId: string, slide: Slide): void {
  db.run(
    'INSERT INTO slide (id, venue_id, playlist_id, position, layout, config, duration_sec, enabled, until, expires_at, solo) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
    slide.id,
    venueId,
    slide.playlistId,
    slide.position,
    slide.layout,
    JSON.stringify(slide.config),
    slide.durationSec,
    slide.enabled ? 1 : 0,
    slide.until,
    slide.expiresAt,
    slide.solo ? 1 : 0,
  )
}

export interface Temporary {
  until: 'next' | 'tonight'
  expiresAt: number | null
  solo: boolean
}

export function addSlide(
  db: Db,
  venueId: string,
  playlistId: string,
  layout: LayoutId,
  config: unknown,
  durationSec = 20,
  temporary?: Temporary,
): Slide {
  if (!(layout in LAYOUT_SCHEMAS)) throw new UserError('Unknown layout.')
  getPlaylist(db, venueId, playlistId)
  const next = db.get<{ n: number }>('SELECT COALESCE(MAX(position), -1) + 1 AS n FROM slide WHERE playlist_id = ?', playlistId)
  const slide: Slide = {
    id: id('sl'),
    playlistId,
    position: next?.n ?? 0,
    layout,
    config: slideConfig(layout, config) as Record<string, unknown>,
    durationSec,
    enabled: true,
    until: temporary?.until ?? null,
    expiresAt: temporary?.expiresAt ?? null,
    solo: temporary?.solo ?? false,
  }
  insertSlide(db, venueId, slide)
  return slide
}

/** Removes temporary slides: those past their time, or all of a playlist's "until the next one" slides. */
export function clearTemporary(db: Db, where: { venueId: string; playlistId?: string; all?: boolean } | { expiredBefore: number }): string[] {
  if ('expiredBefore' in where) {
    const rows = db.all<{ venue_id: string }>('SELECT DISTINCT venue_id FROM slide WHERE expires_at IS NOT NULL AND expires_at <= ?', where.expiredBefore)
    db.run('DELETE FROM slide WHERE expires_at IS NOT NULL AND expires_at <= ?', where.expiredBefore)
    return rows.map((r) => r.venue_id)
  }
  const kinds = where.all ? "until IS NOT NULL" : "until = 'next'"
  db.run(`DELETE FROM slide WHERE venue_id = ? AND ${kinds} AND (? IS NULL OR playlist_id = ?)`, where.venueId, where.playlistId ?? null, where.playlistId ?? null)
  return [where.venueId]
}

export function updateSlide(
  db: Db,
  venueId: string,
  slideId: string,
  patch: { layout?: LayoutId; config?: Record<string, unknown>; durationSec?: number; enabled?: boolean },
): Slide {
  const current = getSlide(db, venueId, slideId)
  const layout = patch.layout ?? current.layout
  // A partial config is merged over what is stored, then normalised for the layout.
  const config = slideConfig(layout, { ...current.config, ...(patch.config ?? {}) }) as Record<string, unknown>
  db.run(
    'UPDATE slide SET layout = ?, config = ?, duration_sec = ?, enabled = ? WHERE id = ?',
    layout,
    JSON.stringify(config),
    patch.durationSec ?? current.durationSec,
    (patch.enabled ?? current.enabled) ? 1 : 0,
    slideId,
  )
  return getSlide(db, venueId, slideId)
}

export function duplicateSlide(db: Db, venueId: string, slideId: string): Slide {
  const source = getSlide(db, venueId, slideId)
  return db.tx(() => {
    db.run('UPDATE slide SET position = position + 1 WHERE playlist_id = ? AND position > ?', source.playlistId, source.position)
    const copy = { ...source, id: id('sl'), position: source.position + 1, until: null, expiresAt: null, solo: false }
    insertSlide(db, venueId, copy)
    return copy
  })
}

export function deleteSlide(db: Db, venueId: string, slideId: string): void {
  getSlide(db, venueId, slideId)
  db.run('DELETE FROM slide WHERE id = ? AND venue_id = ?', slideId, venueId)
}
