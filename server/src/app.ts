import { reconcileMedia } from './media/persistence.ts'
import fs from 'node:fs'
import fsp from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { pipeline } from 'node:stream/promises'
import multipart from '@fastify/multipart'
import staticFiles from '@fastify/static'
import type { Media } from '@punters/shared'
import Fastify, { type FastifyInstance, type FastifyReply, type FastifyRequest } from 'fastify'
import { z } from 'zod'
import { failInterruptedJobs } from './ai/jobs.ts'
import { checkPasscode, clearCookie, hasPasscode, resolveCtx, sessionCookie } from './auth.ts'
import { config, mediaDir } from './config.ts'
import type { App, Ctx } from './context.ts'
import { Db } from './db.ts'
import { UserError } from './errors.ts'
import { handleMcp } from './mcp.ts'
import { IMAGE_TYPES, VIDEO_TYPES, ingestImage, ingestVideo } from './media/pipeline.ts'
import { getOp } from './ops/index.ts'
import type { Op } from './ops/registry.ts'
import { hashToken } from './ops/system.ts'
import { Hub } from './realtime.ts'
import { clearTemporary, deviceByKey, hello, pruneWaiting, touch } from './store/screens.ts'
import { tvFeed } from './tv.ts'

export interface Server {
  http: FastifyInstance
  app: App
  close(): Promise<void>
}

const Hello = z.object({
  key: z.string().max(100).optional(),
  /** One value per computer, shared by every window it opens. */
  hardware: z.string().max(60).default(''),
  output: z.number().int().min(1).max(32).default(1),
  width: z.number().int().min(1).max(20000).default(1920),
  height: z.number().int().min(1).max(20000).default(1080),
})

/** Validates, runs, and tells every screen and admin page when something changed. */
async function runOp(ctx: Ctx, op: Op, raw: unknown): Promise<unknown> {
  const input = op.input.safeParse(raw ?? {})
  if (!input.success) {
    const issue = input.error.issues[0]
    throw new UserError(`${issue?.path.join('.') || 'Input'}: ${issue?.message ?? 'not valid'}`)
  }
  const result = await op.run(ctx, input.data)
  if (!op.readOnly) ctx.app.hub.changed(ctx.venueId)
  return result
}

export async function buildServer(options: { dbFile?: string } = {}): Promise<Server> {
  const db = new Db(options.dbFile ?? path.join(config.dataDir, 'punters.db'))
  reconcileMedia(db)
  const app: App = { db, hub: new Hub() }
  failInterruptedJobs(app)
  const http = Fastify({ bodyLimit: 16 * 1024 * 1024, logger: process.env.PUNTERS_LOG === '1' })
  await http.register(multipart, { limits: { fileSize: config.maxUploadMb * 1024 * 1024, files: 40 } })

  http.setErrorHandler((error, _request, reply) => {
    if (error instanceof UserError) return reply.status(error.status).send({ ok: false, error: error.message })
    const status = (error as { statusCode?: number }).statusCode ?? 500
    if (status >= 500) console.error(error)
    return reply.status(status).send({ ok: false, error: status >= 500 ? 'Something went wrong on the server.' : (error as Error).message })
  })

  const ctxOf = (request: FastifyRequest) => resolveCtx(app, request, hashToken)

  http.get('/api/health', () => ({ ok: true, version: config.version }))

  // ---------- Passcode (self-hosted) ----------

  http.get('/api/session', (request) => {
    try {
      ctxOf(request)
      return { ok: true, signedIn: true, passcode: hasPasscode(db), mode: config.mode }
    } catch {
      return { ok: true, signedIn: false, passcode: hasPasscode(db), mode: config.mode }
    }
  })

  http.post('/api/login', (request, reply) => {
    const { passcode } = z.object({ passcode: z.string().max(100) }).parse(request.body)
    if (!checkPasscode(db, passcode)) throw new UserError('That passcode is not right.', 401)
    return reply.header('set-cookie', sessionCookie(db)).send({ ok: true })
  })

  http.post('/api/logout', (_request, reply) => reply.header('set-cookie', clearCookie()).send({ ok: true }))

  // ---------- Operations: the admin interface and scripts ----------

  http.post('/api/rpc/:name', async (request) => {
    const ctx = ctxOf(request)
    const op = getOp((request.params as { name: string }).name)
    if (!op) throw new UserError('Unknown operation.', 404)
    return { ok: true, result: (await runOp(ctx, op, request.body)) ?? null }
  })

  http.get('/api/events', (request, reply) => {
    const ctx = ctxOf(request)
    reply.hijack()
    app.hub.attach(reply.raw, { venueId: ctx.venueId, deviceId: null })
  })

  // ---------- Operations: agents ----------

  http.all('/mcp', async (request, reply) => {
    await handleMcp(ctxOf(request), request, reply, runOp)
  })

  // ---------- Uploads ----------

  http.post('/api/media', async (request) => {
    const ctx = ctxOf(request)
    const added: Media[] = []
    const rejected: { name: string; reason: string }[] = []
    for await (const part of request.files()) {
      const tmp = path.join(os.tmpdir(), `punters-${process.pid}-${Date.now()}-${Math.random().toString(36).slice(2)}`)
      try {
        await pipeline(part.file, fs.createWriteStream(tmp))
        if (part.file.truncated) throw new UserError(`It is larger than ${config.maxUploadMb} MB.`)
        if (part.mimetype in VIDEO_TYPES) added.push(await ingestVideo(db, ctx.venueId, tmp, part.mimetype, { name: part.filename }))
        else if (part.mimetype in IMAGE_TYPES) added.push(await ingestImage(db, ctx.venueId, tmp, { name: part.filename }))
        else throw new UserError('Use a JPG, PNG or WebP picture, or an MP4 or WebM video.')
      } catch (error) {
        if (!(error instanceof UserError)) console.error(error)
        rejected.push({ name: part.filename, reason: error instanceof UserError ? error.message : 'It could not be read.' })
      } finally {
        await fsp.rm(tmp, { force: true })
      }
    }
    if (added.length > 0) app.hub.changed(ctx.venueId)
    return { ok: true, result: { added, rejected } }
  })

  // ---------- TVs ----------
  // A TV proves who it is with the key it was given on first contact. It needs
  // no sign-in: all it can ever read is its own feed.

  const deviceOf = (request: FastifyRequest) => {
    const device = deviceByKey(db, String((request.query as { key?: string }).key ?? ''))
    if (!device) throw new UserError('This TV is not known to the server.', 404)
    return device
  }

  http.post('/api/tv/hello', (request) => {
    const device = hello(db, Hello.parse(request.body ?? {}))
    return { ok: true, result: { key: device.key, feed: tvFeed(app, device) } }
  })

  http.get('/api/tv/feed', (request) => {
    const device = deviceOf(request)
    touch(db, device.id)
    return { ok: true, result: tvFeed(app, device) }
  })

  http.get('/api/tv/events', (request, reply) => {
    const device = deviceOf(request)
    reply.hijack()
    // A TV coming or going changes what the admin shows: online dots, TVs waiting to be added.
    const announce = () => {
      const venueId = deviceByKey(db, device.key)?.venueId ?? (config.mode === 'selfhosted' ? db.get<{ id: string }>('SELECT id FROM venue LIMIT 1')?.id : undefined)
      if (venueId) app.hub.changed(venueId)
    }
    app.hub.attach(reply.raw, { venueId: device.venueId, deviceId: device.id }, announce)
    announce()
  })

  // Temporary slides leave by themselves. TVs already drop them on time; this
  // tidies the list and updates the admin.
  const sweep = setInterval(() => {
    for (const venueId of clearTemporary(db, { expiredBefore: Date.now() })) app.hub.changed(venueId)
    pruneWaiting(db, app.hub.isOnline)
  }, 30_000)
  sweep.unref()

  // ---------- Files ----------

  fs.mkdirSync(mediaDir(), { recursive: true })
  // Stored pictures. Not under /media, which is a page of the admin.
  await http.register(staticFiles, { root: mediaDir(), prefix: '/files/', immutable: true, maxAge: '365d', decorateReply: false })
  if (fs.existsSync(config.webDir)) {
    await http.register(staticFiles, { root: config.webDir, prefix: '/', wildcard: false })
    http.setNotFoundHandler((request: FastifyRequest, reply: FastifyReply) => {
      if (request.url.startsWith('/api/') || request.url.startsWith('/files/') || request.url.startsWith('/mcp')) {
        return reply.status(404).send({ ok: false, error: 'Not found.' })
      }
      return reply.sendFile('index.html')
    })
  }

  return {
    http,
    app,
    async close() {
      clearInterval(sweep)
      app.hub.close()
      await http.close()
      db.close()
    },
  }
}
