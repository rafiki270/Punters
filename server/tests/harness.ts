import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'

// The server reads its settings when first imported, so point it at a scratch
// folder before that happens.
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'punters-test-'))
process.env.PUNTERS_DATA = dir
process.env.PUNTERS_WEB = path.join(dir, 'no-web')
for (const key of ['ANTHROPIC_API_KEY', 'OPENAI_API_KEY', 'GEMINI_API_KEY', 'GOOGLE_API_KEY']) delete process.env[key]

const { buildServer } = await import('../src/app.ts')
const { soleVenueId } = await import('../src/store/venue.ts')

export type TestServer = Awaited<ReturnType<typeof start>>

export async function start() {
  const server = await buildServer({ dbFile: ':memory:' })
  soleVenueId(server.app.db)
  const headers: Record<string, string> = {}
  /** Calls an operation and returns its result, or throws with the server's message. */
  async function rpc<T = any>(name: string, input: unknown = {}): Promise<T> {
    const response = await server.http.inject({ method: 'POST', url: `/api/rpc/${name}`, payload: input as object, headers })
    const body = response.json() as { ok: boolean; result?: T; error?: string }
    if (!body.ok) throw Object.assign(new Error(body.error), { status: response.statusCode })
    return body.result as T
  }
  /** A TV starting up. Returns its key and what it was told to show. */
  async function tv(key?: string, size = { width: 1920, height: 1080 }) {
    const response = await server.http.inject({ method: 'POST', url: '/api/tv/hello', payload: { key, hardware: 'pc-1', output: 1, ...size } })
    return (response.json() as { result: { key: string; feed: any } }).result
  }
  return { server, rpc, tv, headers, dir, close: () => server.close() }
}

/** Waits for background picture work to finish and returns the finished job. */
export async function settle(t: TestServer, jobId: string): Promise<any> {
  for (let i = 0; i < 200; i++) {
    const job = (await t.rpc('venue.get')).jobs.find((j: any) => j.id === jobId)
    if (job && job.status !== 'running') return job
    await new Promise((resolve) => setTimeout(resolve, 25))
  }
  throw new Error('job did not finish')
}
