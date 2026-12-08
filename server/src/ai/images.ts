/**
 * Image models. Two providers sit behind one interface so a venue can use
 * whichever account it has; neither is required for the app to work.
 */
import type { AiStatus } from '@punters/shared'
import { config } from '../config.ts'
import type { Db } from '../db.ts'
import { UserError } from '../errors.ts'
import { getSetting } from '../store/venue.ts'

export type Shape = 'landscape' | 'portrait' | 'square'

export interface ImageRequest {
  prompt: string
  shape: Shape
  /** Pictures to edit or to use as references. Empty for pure generation. */
  images: { data: Buffer; mime: string }[]
}

export interface ImageProvider {
  name: string
  make(request: ImageRequest): Promise<Buffer>
}

async function fail(provider: string, response: Response): Promise<never> {
  let detail = ''
  try {
    const body = (await response.json()) as { error?: { message?: string } }
    detail = body.error?.message ?? ''
  } catch {
    // The body was not JSON; the status code alone will have to do.
  }
  if (response.status === 401 || response.status === 403) {
    throw new UserError(`${provider} did not accept the key. Check it in Settings.`, 502)
  }
  if (response.status === 429) throw new UserError(`${provider} is rate-limiting this account. Try again in a minute.`, 502)
  throw new UserError(`${provider} could not make the picture${detail ? `: ${detail}` : '.'}`, 502)
}

function openai(key: string, model: string): ImageProvider {
  const size = { landscape: '1536x1024', portrait: '1024x1536', square: '1024x1024' }
  return {
    name: 'OpenAI',
    async make({ prompt, shape, images }) {
      let response: Response
      if (images.length === 0) {
        response = await fetch('https://api.openai.com/v1/images/generations', {
          method: 'POST',
          headers: { authorization: `Bearer ${key}`, 'content-type': 'application/json' },
          body: JSON.stringify({ ...(model ? { model } : {}), prompt, size: size[shape], quality: 'high' }),
          signal: AbortSignal.timeout(240_000),
        })
      } else {
        const form = new FormData()
        if (model) form.append('model', model)
        form.append('prompt', prompt)
        form.append('size', size[shape])
        form.append('quality', 'high')
        images.forEach((image, index) =>
          form.append('image[]', new Blob([new Uint8Array(image.data)], { type: image.mime }), `image-${index}.png`),
        )
        response = await fetch('https://api.openai.com/v1/images/edits', {
          method: 'POST',
          headers: { authorization: `Bearer ${key}` },
          body: form,
          signal: AbortSignal.timeout(240_000),
        })
      }
      if (!response.ok) await fail('OpenAI', response)
      const body = (await response.json()) as { data?: { b64_json?: string }[] }
      const encoded = body.data?.[0]?.b64_json
      if (!encoded) throw new UserError('OpenAI returned no picture.', 502)
      return Buffer.from(encoded, 'base64')
    },
  }
}

/** Finds the first base64 image anywhere in a response, whatever its nesting. */
function findImage(value: unknown): string | null {
  if (Array.isArray(value)) {
    for (const entry of value) {
      const found = findImage(entry)
      if (found) return found
    }
    return null
  }
  if (value && typeof value === 'object') {
    const record = value as Record<string, unknown>
    if (record.type === 'image' && typeof record.data === 'string') return record.data
    for (const entry of Object.values(record)) {
      const found = findImage(entry)
      if (found) return found
    }
  }
  return null
}

function gemini(key: string, model: string): ImageProvider {
  const ratio = { landscape: '16:9', portrait: '9:16', square: '1:1' }
  return {
    name: 'Google Gemini',
    async make({ prompt, shape, images }) {
      const response = await fetch('https://generativelanguage.googleapis.com/v1beta/interactions', {
        method: 'POST',
        headers: { 'x-goog-api-key': key, 'content-type': 'application/json', 'api-revision': '2026-05-20' },
        body: JSON.stringify({
          model: model || 'gemini-3.1-flash-image',
          input: [
            { type: 'text', text: prompt },
            ...images.map((image) => ({ type: 'image', mime_type: image.mime, data: image.data.toString('base64') })),
          ],
          response_format: { type: 'image', aspect_ratio: ratio[shape] },
        }),
        signal: AbortSignal.timeout(240_000),
      })
      if (!response.ok) await fail('Gemini', response)
      const encoded = findImage(await response.json())
      if (!encoded) throw new UserError('Gemini returned no picture.', 502)
      return Buffer.from(encoded, 'base64')
    },
  }
}

interface Keys {
  anthropic: string
  imageProvider: 'openai' | 'gemini' | ''
  imageKey: string
  imageModel: string
}

/** Keys from the environment win; a self-hosted venue may also save its own in Settings. */
export function aiKeys(db: Db): Keys {
  const saved = {
    anthropic: getSetting(db, 'ai.anthropicKey') ?? '',
    provider: getSetting(db, 'ai.imageProvider') ?? '',
    imageKey: getSetting(db, 'ai.imageKey') ?? '',
  }
  let imageProvider: Keys['imageProvider'] = ''
  let imageKey = ''
  if (config.openaiKey) [imageProvider, imageKey] = ['openai', config.openaiKey]
  else if (config.geminiKey) [imageProvider, imageKey] = ['gemini', config.geminiKey]
  else if (saved.imageKey && (saved.provider === 'openai' || saved.provider === 'gemini')) {
    ;[imageProvider, imageKey] = [saved.provider, saved.imageKey]
  }
  return {
    anthropic: config.anthropicKey || saved.anthropic,
    imageProvider,
    imageKey,
    imageModel: process.env.PUNTERS_IMAGE_MODEL ?? '',
  }
}

export function imageProvider(db: Db): ImageProvider | null {
  const keys = aiKeys(db)
  if (keys.imageProvider === 'openai') return openai(keys.imageKey, keys.imageModel)
  if (keys.imageProvider === 'gemini') return gemini(keys.imageKey, keys.imageModel)
  return null
}

export function aiStatus(db: Db): AiStatus {
  const keys = aiKeys(db)
  const provider = imageProvider(db)
  return { research: keys.anthropic !== '', images: provider !== null, imageProvider: provider?.name ?? null }
}
