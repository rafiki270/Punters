/**
 * Looks an item up on the web: what it is, what goes in it and what it looks
 * like. The result prefills the item and briefs the picture generator.
 */
import Anthropic from '@anthropic-ai/sdk'
import { UserError } from '../errors.ts'

export interface Research {
  /** False when the name is not a recognised drink or dish (a house special). */
  known: boolean
  /** One menu line: ingredients for a drink, a short description for food. */
  description: string
  glass: string
  garnish: string
  /** What it looks like, for a photographer who has never seen one. */
  appearance: string
  /** Pages the description came from. */
  sources: string[]
}

const SYSTEM = `You research menu items for a venue's menu screens. Given the name of a drink or dish, find out what it is and what it looks like when served, using one or two quick web searches. Be fast: stop as soon as you are confident.

Reply with one JSON object and nothing else:
{
  "known": true if this is a recognised drink or dish with an established recipe or look, false if you cannot find it or it appears to be a house original,
  "description": for a cocktail or mixed drink, the ingredients as a short comma-separated menu line (e.g. "Gin, Campari, sweet vermouth"); for food, one plain sentence a menu would print. No sales language,
  "glass": the usual glass or serving vessel, or "" if none applies,
  "garnish": the usual garnish, or "",
  "appearance": two or three factual sentences on how it looks when served: colour, clarity, ice, foam, layers, vessel, garnish placement. Written for someone who must photograph it and has never seen one,
  "sources": up to three URLs of pages you relied on that show a picture of it
}
If "known" is false, leave the other text fields as "" and sources as [].`

function parse(text: string): Research {
  const start = text.indexOf('{')
  const end = text.lastIndexOf('}')
  if (start === -1 || end <= start) throw new UserError('The lookup came back unreadable. Try again.', 502)
  let raw: Record<string, unknown>
  try {
    raw = JSON.parse(text.slice(start, end + 1)) as Record<string, unknown>
  } catch {
    throw new UserError('The lookup came back unreadable. Try again.', 502)
  }
  const str = (value: unknown, max: number) => (typeof value === 'string' ? value.trim().slice(0, max) : '')
  return {
    known: raw.known === true,
    description: str(raw.description, 400),
    glass: str(raw.glass, 80),
    garnish: str(raw.garnish, 120),
    appearance: str(raw.appearance, 700),
    sources: Array.isArray(raw.sources) ? raw.sources.filter((s): s is string => typeof s === 'string').slice(0, 3) : [],
  }
}

export async function researchItem(apiKey: string, name: string, kind: string, model: string): Promise<Research> {
  const client = new Anthropic({ apiKey })
  const question = `Menu item: "${name}"\nSection type: ${kind}`
  let messages: Anthropic.Beta.BetaMessageParam[] = [{ role: 'user', content: question }]
  try {
    // A web-search turn can pause; resending it lets the server carry on.
    for (let attempt = 0; attempt < 4; attempt++) {
      const response = await client.beta.messages.create({
        model,
        max_tokens: 4000,
        // Speed matters more than depth here: the person is waiting on a form.
        output_config: { effort: 'low' },
        betas: ['server-side-fallback-2026-07-01'],
        fallbacks: 'default',
        system: SYSTEM,
        tools: [{ type: 'web_search_20260209', name: 'web_search', max_uses: 3 }],
        messages,
      })
      if (response.stop_reason === 'pause_turn') {
        messages = [{ role: 'user', content: question }, { role: 'assistant', content: response.content }]
        continue
      }
      if (response.stop_reason === 'refusal') throw new UserError('The lookup was declined for this name.', 502)
      const text = response.content.flatMap((block) => (block.type === 'text' ? [block.text] : [])).join('')
      return parse(text)
    }
    throw new UserError('The lookup took too long. Try again.', 504)
  } catch (error) {
    if (error instanceof UserError) throw error
    if (error instanceof Anthropic.AuthenticationError) throw new UserError('The Anthropic key was not accepted. Check it in Settings.', 502)
    if (error instanceof Anthropic.RateLimitError) throw new UserError('The lookup is rate-limited right now. Try again in a minute.', 502)
    if (error instanceof Anthropic.APIError) throw new UserError(`The lookup failed: ${error.message}`, 502)
    throw error
  }
}

export { parse as parseResearch }
