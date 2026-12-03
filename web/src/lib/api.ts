import type { Media, Snapshot, TvFeed } from '@punters/shared'

export class ApiError extends Error {
  readonly status: number
  constructor(message: string, status: number) {
    super(message)
    this.status = status
  }
}

async function read<T>(response: Response): Promise<T> {
  let body: { ok?: boolean; result?: T; error?: string } = {}
  try {
    body = await response.json()
  } catch {
    // Not JSON: fall through to the generic message below.
  }
  if (!response.ok || !body.ok) throw new ApiError(body.error ?? 'The server could not be reached.', response.status)
  return body.result as T
}

/** Runs one operation on the server. The same list of operations is offered to agents over MCP. */
export async function rpc<T = unknown>(name: string, input: unknown = {}): Promise<T> {
  let response: Response
  try {
    response = await fetch(`/api/rpc/${name}`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(input),
    })
  } catch {
    throw new ApiError('The server could not be reached. Check the connection and try again.', 0)
  }
  return read<T>(response)
}

export const getSnapshot = () => rpc<Snapshot>('venue.get')

export interface UploadResult {
  added: Media[]
  rejected: { name: string; reason: string }[]
}

/** Uploads files with progress from 0 to 1. */
export function upload(files: File[], onProgress: (fraction: number) => void): Promise<UploadResult> {
  return new Promise((resolve, reject) => {
    const form = new FormData()
    for (const file of files) form.append('file', file, file.name)
    const xhr = new XMLHttpRequest()
    xhr.open('POST', '/api/media')
    xhr.upload.onprogress = (event) => event.lengthComputable && onProgress(event.loaded / event.total)
    xhr.onerror = () => reject(new ApiError('The upload was interrupted. Try again.', 0))
    xhr.onload = () => {
      try {
        const body = JSON.parse(xhr.responseText) as { ok: boolean; result?: UploadResult; error?: string }
        if (body.ok && body.result) resolve(body.result)
        else reject(new ApiError(body.error ?? 'The upload failed.', xhr.status))
      } catch {
        reject(new ApiError('The upload failed.', xhr.status))
      }
    }
    xhr.send(form)
  })
}

export interface Session {
  signedIn: boolean
  passcode: boolean
  mode: 'selfhosted' | 'hosted'
}

export const getSession = () => fetch('/api/session').then((r) => r.json() as Promise<Session>)

export async function login(passcode: string): Promise<void> {
  const response = await fetch('/api/login', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ passcode }),
  })
  await read(response)
}

// ---------- TV ----------

export interface HelloInput {
  key?: string
  /** One value per computer, shared by every window it opens. */
  hardware: string
  output: number
  width: number
  height: number
}

export async function tvHello(input: HelloInput): Promise<{ key: string; feed: TvFeed }> {
  const response = await fetch('/api/tv/hello', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(input),
  })
  return read(response)
}

export async function tvFeed(key: string): Promise<TvFeed> {
  return read(await fetch(`/api/tv/feed?key=${encodeURIComponent(key)}`))
}
