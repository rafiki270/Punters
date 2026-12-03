import assert from 'node:assert/strict'
import { after, before, test } from 'node:test'
import { toolName } from '../src/mcp.ts'
import { listOps } from '../src/ops/index.ts'
import { parseResearch } from '../src/ai/research.ts'
import { type TestServer, start } from './harness.ts'

let t: TestServer
before(async () => {
  t = await start()
  await t.rpc('venue.setup', { name: 'The Crown', kind: 'pub' })
})
after(() => t.close())

async function mcp(body: object, headers: Record<string, string> = {}) {
  const response = await t.server.http.inject({
    method: 'POST',
    url: '/mcp',
    payload: body,
    headers: { accept: 'application/json, text/event-stream', 'content-type': 'application/json', ...headers },
  })
  return { status: response.statusCode, body: response.payload ? JSON.parse(response.payload) : null }
}

test('every operation is described and has a unique tool name', () => {
  const ops = listOps()
  assert.ok(ops.length >= 40)
  assert.equal(new Set(ops.map(toolName)).size, ops.length)
  for (const op of ops) {
    assert.match(op.name, /^[a-z]+\.[a-z_]+$/)
    assert.ok(op.summary.length >= 20, op.name)
  }
})

test('MCP offers every operation as a tool and runs them', async () => {
  const list = await mcp({ jsonrpc: '2.0', id: 1, method: 'tools/list' })
  assert.equal(list.status, 200)
  const names = list.body.result.tools.map((tool: any) => tool.name).sort()
  assert.deepEqual(names, listOps().map(toolName).sort())
  const add = list.body.result.tools.find((tool: any) => tool.name === 'menu_add_item')
  assert.deepEqual(add.inputSchema.required.sort(), ['name', 'sectionId'])

  const section = (await t.rpc('venue.get')).sections.find((s: any) => s.kind === 'cocktail')
  const call = await mcp({
    jsonrpc: '2.0',
    id: 2,
    method: 'tools/call',
    params: { name: 'menu_add_item', arguments: { sectionId: section.id, name: 'Paloma', prices: { '': 900 } } },
  })
  assert.equal(JSON.parse(call.body.result.content[0].text).name, 'Paloma')
  assert.ok((await t.rpc('venue.get')).items.some((i: any) => i.name === 'Paloma'), 'the admin sees what the agent did')

  const bad = await mcp({ jsonrpc: '2.0', id: 3, method: 'tools/call', params: { name: 'menu_delete_item', arguments: { id: 'nope' } } })
  assert.equal(bad.body.result.isError, true)
  assert.match(bad.body.result.content[0].text, /no longer exists/)
})

test('a passcode locks the admin; a session or a token opens it', async () => {
  const made = await t.rpc('tokens.create', { name: 'Assistant' })
  assert.match(made.token, /^pk_/)
  await assert.rejects(t.rpc('system.set_passcode', { passcode: 'abc' }), /at least 4/)
  await t.rpc('system.set_passcode', { passcode: 'hops1234' })

  await assert.rejects(t.rpc('venue.get'), (e: any) => e.status === 401)
  assert.equal((await mcp({ jsonrpc: '2.0', id: 1, method: 'tools/list' })).status, 401)

  const wrong = await t.server.http.inject({ method: 'POST', url: '/api/login', payload: { passcode: 'nope' } })
  assert.equal(wrong.statusCode, 401)
  const login = await t.server.http.inject({ method: 'POST', url: '/api/login', payload: { passcode: 'hops1234' } })
  t.headers.cookie = String(login.headers['set-cookie']).split(';')[0]!
  assert.equal((await t.rpc('venue.get')).venue.name, 'The Crown')

  delete t.headers.cookie
  t.headers.authorization = `Bearer ${made.token}`
  assert.equal((await t.rpc('tokens.list'))[0].name, 'Assistant')
  assert.equal((await mcp({ jsonrpc: '2.0', id: 1, method: 'tools/list' }, { authorization: `Bearer ${made.token}` })).status, 200)

  await t.rpc('tokens.revoke', { id: made.id })
  await assert.rejects(t.rpc('venue.get'), (e: any) => e.status === 401)
  delete t.headers.authorization
  // A TV needs no passcode: it only ever sees its own feed.
  assert.equal((await t.tv()).feed.venue, null)
})

test('research replies are read defensively', () => {
  const parsed = parseResearch('Here you go:\n{"known": true, "description": "Gin, Campari, sweet vermouth", "glass": "Rocks", "garnish": "Orange peel", "appearance": "Deep red.", "sources": ["https://example.com/a", 7]}')
  assert.deepEqual(parsed, { known: true, description: 'Gin, Campari, sweet vermouth', glass: 'Rocks', garnish: 'Orange peel', appearance: 'Deep red.', sources: ['https://example.com/a'] })
  assert.throws(() => parseResearch('no json here'), /unreadable/)
})
