/**
 * Fetches reference pictures found during research. The addresses come from
 * the open web, so every request is checked before it leaves: public hosts
 * only, pictures only, small and quick.
 */
import { lookup } from 'node:dns/promises'
import { isIP } from 'node:net'

const MAX_BYTES = 8 * 1024 * 1024

function isPrivate(address: string): boolean {
  if (isIP(address) === 6) {
    const a = address.toLowerCase()
    return a === '::1' || a.startsWith('fc') || a.startsWith('fd') || a.startsWith('fe80') || a.startsWith('::ffff:')
  }
  const [a = 0, b = 0] = address.split('.').map(Number)
  return a === 10 || a === 127 || a === 0 || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || (a === 169 && b === 254) || a >= 224
}

async function safeUrl(raw: string): Promise<URL | null> {
  let url: URL
  try {
    url = new URL(raw)
  } catch {
    return null
  }
  if (url.protocol !== 'https:' && url.protocol !== 'http:') return null
  try {
    const addresses = await lookup(url.hostname, { all: true })
    if (addresses.length === 0 || addresses.some((a) => isPrivate(a.address))) return null
  } catch {
    return null
  }
  return url
}

async function read(response: Response, limit: number): Promise<Buffer | null> {
  const chunks: Uint8Array[] = []
  let size = 0
  for await (const chunk of response.body as unknown as AsyncIterable<Uint8Array>) {
    size += chunk.length
    if (size > limit) return null
    chunks.push(chunk)
  }
  return Buffer.concat(chunks)
}

/** A page's lead picture, as its publisher declares it. */
async function leadImage(page: URL): Promise<string | null> {
  const response = await fetch(page, { redirect: 'error', signal: AbortSignal.timeout(6000), headers: { accept: 'text/html' } })
  if (!response.ok || !(response.headers.get('content-type') ?? '').includes('html')) return null
  const html = (await read(response, 600_000))?.toString('utf8') ?? ''
  const match =
    html.match(/<meta[^>]+property=["']og:image["'][^>]+content=["']([^"']+)["']/i) ??
    html.match(/<meta[^>]+content=["']([^"']+)["'][^>]+property=["']og:image["']/i)
  return match?.[1] ? new URL(match[1], page).toString() : null
}

export async function fetchImage(raw: string): Promise<{ data: Buffer; mime: string } | null> {
  try {
    const url = await safeUrl(raw)
    if (!url) return null
    const response = await fetch(url, { redirect: 'error', signal: AbortSignal.timeout(8000) })
    const mime = (response.headers.get('content-type') ?? '').split(';')[0] ?? ''
    if (!response.ok || !['image/jpeg', 'image/png', 'image/webp'].includes(mime)) return null
    const data = await read(response, MAX_BYTES)
    return data ? { data, mime } : null
  } catch {
    return null
  }
}

/** Up to `limit` reference pictures from the pages research cited. */
export async function referenceImages(pages: string[], limit = 3): Promise<{ data: Buffer; mime: string }[]> {
  const found: { data: Buffer; mime: string }[] = []
  for (const raw of pages) {
    if (found.length >= limit) break
    try {
      const page = await safeUrl(raw)
      const lead = page ? await leadImage(page) : null
      const image = lead ? await fetchImage(lead) : null
      if (image) found.push(image)
    } catch {
      // One unreachable page must not stop the others.
    }
  }
  return found
}
