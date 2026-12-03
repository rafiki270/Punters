/**
 * A TV keeps its identity for good. The key is written to a long-lived cookie
 * and to local storage; either one is enough to recognise the TV after a
 * restart or a power cut.
 */
const TEN_YEARS = 60 * 60 * 24 * 365 * 10

function readCookie(name: string): string | null {
  const found = document.cookie.split(';').map((c) => c.trim()).find((c) => c.startsWith(`${name}=`))
  return found ? decodeURIComponent(found.slice(name.length + 1)) : null
}

function writeCookie(name: string, value: string): void {
  document.cookie = `${name}=${encodeURIComponent(value)}; Max-Age=${TEN_YEARS}; Path=/; SameSite=Lax`
}

function readStore(name: string): string | null {
  try {
    return localStorage.getItem(name)
  } catch {
    return null
  }
}

function writeStore(name: string, value: string | null): void {
  try {
    if (value === null) localStorage.removeItem(name)
    else localStorage.setItem(name, value)
  } catch {
    // Storage can be switched off in a kiosk browser; the cookie still holds.
  }
}

/** Which of this computer's displays the window is on: 1 unless the address says otherwise. */
export function outputNumber(): number {
  const value = Number(new URLSearchParams(location.search).get('output') ?? '1')
  return Number.isInteger(value) && value >= 1 && value <= 32 ? value : 1
}

const keyName = (output: number) => (output === 1 ? 'punters_tv' : `punters_tv_${output}`)

export function loadKey(output: number): string | undefined {
  return readCookie(keyName(output)) ?? readStore(keyName(output)) ?? undefined
}

export function saveKey(output: number, key: string): void {
  // Written every time, which also renews the cookie's life.
  writeCookie(keyName(output), key)
  writeStore(keyName(output), key)
}

export function forgetKey(output: number): void {
  document.cookie = `${keyName(output)}=; Max-Age=0; Path=/; SameSite=Lax`
  writeStore(keyName(output), null)
}

/** One value per computer, shared by every window it opens. */
export function hardwareId(): string {
  let value = readCookie('punters_hw') ?? readStore('punters_hw')
  if (!value) value = crypto.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(36).slice(2)}`
  writeCookie('punters_hw', value)
  writeStore('punters_hw', value)
  return value
}

export function cachedFeed<T>(output: number): T | null {
  try {
    return JSON.parse(readStore(`punters_feed_${output}`) ?? 'null') as T | null
  } catch {
    return null
  }
}

export function cacheFeed(output: number, feed: unknown): void {
  writeStore(`punters_feed_${output}`, JSON.stringify(feed))
}
