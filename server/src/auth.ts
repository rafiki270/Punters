/**
 * Who is calling. Three ways in:
 *  - an access token (agents and scripts), which also names the venue;
 *  - on a self-hosted server, anyone on the network, unless the venue set a
 *    passcode, in which case a signed session cookie from the passcode page;
 *  - on the hosted service, sign-in through the identity provider (not built yet).
 */
import { createHmac, randomBytes, scryptSync, timingSafeEqual } from 'node:crypto'
import type { FastifyRequest } from 'fastify'
import { config } from './config.ts'
import type { App, Ctx } from './context.ts'
import type { Db } from './db.ts'
import { UserError } from './errors.ts'
import { getSetting, setSetting, soleVenueId } from './store/venue.ts'

const COOKIE = 'punters_session'
const SESSION_DAYS = 30

export const hasPasscode = (db: Db) => getSetting(db, 'auth.passcode') !== null

export function setPasscode(db: Db, passcode: string): void {
  const salt = randomBytes(16)
  const hash = scryptSync(passcode, salt, 32)
  setSetting(db, 'auth.passcode', `${salt.toString('hex')}:${hash.toString('hex')}`)
}

export const clearPasscode = (db: Db) => setSetting(db, 'auth.passcode', null)

export function checkPasscode(db: Db, passcode: string): boolean {
  const stored = getSetting(db, 'auth.passcode')
  if (!stored) return false
  const [salt = '', hash = ''] = stored.split(':')
  const given = scryptSync(passcode, Buffer.from(salt, 'hex'), 32)
  const wanted = Buffer.from(hash, 'hex')
  return given.length === wanted.length && timingSafeEqual(given, wanted)
}

/** Per-install signing key, made on first use and kept in the database. */
function signingKey(db: Db): string {
  let key = getSetting(db, 'auth.signingKey')
  if (!key) {
    key = randomBytes(32).toString('hex')
    setSetting(db, 'auth.signingKey', key)
  }
  return key
}

const sign = (db: Db, value: string) => createHmac('sha256', signingKey(db)).update(value).digest('hex')

export function sessionCookie(db: Db): string {
  const expires = Date.now() + SESSION_DAYS * 24 * 3600 * 1000
  const value = `${expires}.${sign(db, String(expires))}`
  return `${COOKIE}=${value}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${SESSION_DAYS * 24 * 3600}`
}

export const clearCookie = () => `${COOKIE}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0`

function hasSession(db: Db, request: FastifyRequest): boolean {
  const raw = (request.headers.cookie ?? '').split(';').map((c) => c.trim()).find((c) => c.startsWith(`${COOKIE}=`))
  const [expires = '', signature = ''] = (raw?.slice(COOKIE.length + 1) ?? '').split('.')
  if (!expires || Number(expires) < Date.now()) return false
  const wanted = sign(db, expires)
  return signature.length === wanted.length && timingSafeEqual(Buffer.from(signature), Buffer.from(wanted))
}

/** Works out who is calling, or throws 401. */
export function resolveCtx(app: App, request: FastifyRequest, hashToken: (t: string) => string): Ctx {
  const header = request.headers.authorization ?? ''
  if (header.startsWith('Bearer ')) {
    const row = app.db.get<{ id: string; venue_id: string }>('SELECT id, venue_id FROM token WHERE hash = ?', hashToken(header.slice(7).trim()))
    if (!row) throw new UserError('That access token is not valid.', 401)
    app.db.run('UPDATE token SET last_used_at = ? WHERE id = ?', Date.now(), row.id)
    return { app, venueId: row.venue_id, actor: 'agent' }
  }
  if (config.mode === 'selfhosted') {
    if (hasPasscode(app.db) && !hasSession(app.db, request)) throw new UserError('Enter the passcode to continue.', 401)
    return { app, venueId: soleVenueId(app.db), actor: 'person' }
  }
  throw new UserError('Sign-in is not set up on this server yet. Use an access token.', 401)
}
