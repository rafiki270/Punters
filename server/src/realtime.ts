import type { ServerResponse } from 'node:http'

export type ScreenCommand = { type: 'identify'; seconds: number } | { type: 'reload' }

interface Client {
  res: ServerResponse
  venueId: string | null
  /** Set for a TV's connection; null for an admin page. */
  deviceId: string | null
}

/**
 * Live updates over Server-Sent Events. Admin pages and TVs each hold one
 * connection; the server pushes "something changed" and they refetch. A TV's
 * open connection is also how we know it is switched on.
 */
export class Hub {
  private clients = new Set<Client>()
  private timer: NodeJS.Timeout

  constructor() {
    // Comment lines keep proxies from closing idle connections.
    this.timer = setInterval(() => this.clients.forEach((c) => c.res.write(': keep-alive\n\n')), 25_000)
    this.timer.unref()
  }

  attach(res: ServerResponse, who: { venueId: string | null; deviceId: string | null }, onClose?: () => void): void {
    res.writeHead(200, {
      'content-type': 'text/event-stream',
      'cache-control': 'no-cache, no-transform',
      connection: 'keep-alive',
      'x-accel-buffering': 'no',
    })
    res.write('retry: 2000\n\n')
    const client: Client = { res, ...who }
    this.clients.add(client)
    res.on('close', () => {
      this.clients.delete(client)
      onClose?.()
    })
  }

  private send(client: Client, event: string, data: unknown): void {
    client.res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`)
  }

  /** Tell everyone looking at this venue to refetch. */
  changed(venueId: string): void {
    for (const c of this.clients) if (c.venueId === venueId) this.send(c, 'changed', { at: Date.now() })
  }

  /** Something about this TV changed (paired, released): it must refetch. */
  deviceChanged(deviceId: string): void {
    for (const c of this.clients) if (c.deviceId === deviceId) this.send(c, 'changed', { at: Date.now() })
  }

  command(deviceId: string, command: ScreenCommand): void {
    for (const c of this.clients) if (c.deviceId === deviceId) this.send(c, 'command', command)
  }

  isOnline = (deviceId: string): boolean => {
    for (const c of this.clients) if (c.deviceId === deviceId) return true
    return false
  }

  /** Moves a TV's open connection into (or out of) a venue when it is paired or released. */
  setVenue(deviceId: string, venueId: string | null): void {
    for (const c of this.clients) if (c.deviceId === deviceId) c.venueId = venueId
  }

  close(): void {
    clearInterval(this.timer)
    for (const c of this.clients) c.res.end()
    this.clients.clear()
  }
}
