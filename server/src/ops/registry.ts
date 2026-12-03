/**
 * The one list of everything Punters can do. The admin interface calls these
 * operations over HTTP and agents call the same ones over MCP, so anything a
 * person can do, an agent can do, by construction.
 */
import type { z } from 'zod'
import type { Ctx } from '../context.ts'

export interface Op<I extends z.ZodType = z.ZodType> {
  /** Dotted name, e.g. `menu.add_item`. The MCP tool is `menu_add_item`. */
  name: string
  /** What it does, written for a person or an agent choosing a tool. */
  summary: string
  input: I
  /** True when it only reads. Reads never notify screens. */
  readOnly: boolean
  run(ctx: Ctx, input: z.infer<I>): unknown
}

const ops = new Map<string, Op>()

export function defineOp<I extends z.ZodType>(op: Omit<Op<I>, 'readOnly'> & { readOnly?: boolean }): void {
  if (ops.has(op.name)) throw new Error(`Operation ${op.name} is defined twice`)
  ops.set(op.name, { readOnly: false, ...op } as unknown as Op)
}

export const getOp = (name: string): Op | undefined => ops.get(name)
export const listOps = (): Op[] => [...ops.values()]
