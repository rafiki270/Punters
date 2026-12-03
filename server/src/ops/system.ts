import { createHash } from 'node:crypto'
import os from 'node:os'
import { z } from 'zod'
import { clearPasscode, hasPasscode, setPasscode } from '../auth.ts'
import { config } from '../config.ts'
import { UserError } from '../errors.ts'
import { id, secret } from '../ids.ts'
import { defineOp } from './registry.ts'

export const hashToken = (token: string) => createHash('sha256').update(token).digest('hex')

/** Addresses on the local network where a TV can reach this server. */
export function addresses(): string[] {
  const port = config.port === 80 ? '' : `:${config.port}`
  const found: string[] = []
  for (const list of Object.values(os.networkInterfaces())) {
    for (const net of list ?? []) {
      if (net.family === 'IPv4' && !net.internal) found.push(`http://${net.address}${port}`)
    }
  }
  return found
}

defineOp({
  name: 'system.info',
  summary: 'Version, whether this is a self-hosted or hosted server, the addresses TVs can open, and whether a passcode is set.',
  input: z.object({}),
  readOnly: true,
  run: ({ app }) => ({
    version: config.version,
    mode: config.mode,
    addresses: addresses(),
    hostname: os.hostname(),
    passcode: hasPasscode(app.db),
  }),
})

defineOp({
  name: 'system.set_passcode',
  summary: 'Sets a passcode that the admin page asks for (self-hosted). Pass an empty string to remove it.',
  input: z.object({ passcode: z.string().max(100) }),
  run: ({ app }, { passcode }) => {
    if (config.mode !== 'selfhosted') throw new UserError('Sign-in is managed by the service here.', 403)
    if (passcode === '') clearPasscode(app.db)
    else if (passcode.length < 4) throw new UserError('Use at least 4 characters.')
    else setPasscode(app.db, passcode)
    return { passcode: hasPasscode(app.db) }
  },
})

defineOp({
  name: 'tokens.create',
  summary: 'Creates an access token for an AI assistant (MCP) or a script. The token is shown once, in this reply only.',
  input: z.object({ name: z.string().min(1).max(60) }),
  run: ({ app, venueId }, { name }) => {
    const token = `pk_${secret(30)}`
    const tokenId = id('tk')
    app.db.run('INSERT INTO token (id, venue_id, name, hash, created_at) VALUES (?, ?, ?, ?, ?)', tokenId, venueId, name.trim(), hashToken(token), Date.now())
    return { id: tokenId, name: name.trim(), token }
  },
})

defineOp({
  name: 'tokens.list',
  summary: 'Lists access tokens by name, with when each was created and last used. Token values are never shown again.',
  input: z.object({}),
  readOnly: true,
  run: ({ app, venueId }) =>
    app.db
      .all('SELECT id, name, created_at, last_used_at FROM token WHERE venue_id = ? ORDER BY created_at', venueId)
      .map((r) => ({ id: String(r.id), name: String(r.name), createdAt: Number(r.created_at), lastUsedAt: r.last_used_at === null ? null : Number(r.last_used_at) })),
})

defineOp({
  name: 'tokens.revoke',
  summary: 'Revokes an access token. Anything using it stops working at once.',
  input: z.object({ id: z.string() }),
  run: ({ app, venueId }, { id: tokenId }) => app.db.run('DELETE FROM token WHERE id = ? AND venue_id = ?', tokenId, venueId),
})
