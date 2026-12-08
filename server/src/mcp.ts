/**
 * The MCP endpoint. Every operation in the registry becomes a tool, so an
 * agent can do whatever the admin interface can. There is no second list to
 * keep in step.
 */
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js'
import type { FastifyReply, FastifyRequest } from 'fastify'
import { config } from './config.ts'
import type { Ctx } from './context.ts'
import { UserError } from './errors.ts'
import { type Op, listOps } from './ops/registry.ts'

export const toolName = (op: Pick<Op, 'name'>) => op.name.replace(/\./g, '_')

const INSTRUCTIONS =
  'Punters runs the menu screens (TVs) of a venue. Start with venue_get: it returns the menu sections and items, ' +
  'the media library, and each screen with its slides. Prices are in minor units (pence, cents). ' +
  'Changes appear on the TVs within a second. Slow picture work (ai_*) returns a job; read venue_get again to see it finish.'

function buildServer(ctx: Ctx, runOp: (ctx: Ctx, op: Op, input: unknown) => Promise<unknown>): McpServer {
  const server = new McpServer({ name: 'punters', version: config.version }, { instructions: INSTRUCTIONS })
  for (const op of listOps()) {
    server.registerTool(
      toolName(op),
      { description: op.summary, inputSchema: op.input, annotations: { readOnlyHint: op.readOnly } },
      async (input: unknown) => {
        try {
          const result = await runOp(ctx, op, input)
          return { content: [{ type: 'text' as const, text: JSON.stringify(result ?? { ok: true }) }] }
        } catch (error) {
          const message = error instanceof UserError ? error.message : 'Something went wrong on the server.'
          if (!(error instanceof UserError)) console.error(error)
          return { content: [{ type: 'text' as const, text: message }], isError: true }
        }
      },
    )
  }
  return server
}

/** One stateless exchange: a fresh server bound to the caller's venue. */
export async function handleMcp(
  ctx: Ctx,
  request: FastifyRequest,
  reply: FastifyReply,
  runOp: (ctx: Ctx, op: Op, input: unknown) => Promise<unknown>,
): Promise<void> {
  const server = buildServer(ctx, runOp)
  const transport = new StreamableHTTPServerTransport({ sessionIdGenerator: undefined, enableJsonResponse: true })
  reply.hijack()
  reply.raw.on('close', () => {
    void transport.close()
    void server.close()
  })
  await server.connect(transport)
  await transport.handleRequest(request.raw, reply.raw, request.body)
}
