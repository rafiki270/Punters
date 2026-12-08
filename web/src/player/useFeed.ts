import type { TvFeed } from '@punters/shared'
import { useEffect, useRef, useState } from 'react'
import { ApiError, tvFeed, tvHello } from '../lib/api.ts'
import { cacheFeed, cachedFeed, forgetKey, hardwareId, loadKey, outputNumber, saveKey } from './identity.ts'

export type Command = { type: 'identify'; seconds: number } | { type: 'reload' }

export interface FeedState {
  feed: TvFeed | null
  /** Server time minus this TV's time. */
  offsetMs: number
  /** False while the server cannot be reached. The last menu stays on screen. */
  connected: boolean
}

/**
 * Keeps a TV's picture up to date. It introduces itself, listens for changes,
 * and when the network drops it carries on showing what it last had, even
 * across a restart.
 */
export function useFeed(onCommand: (command: Command) => void): FeedState {
  const output = outputNumber()
  const [state, setState] = useState<FeedState>(() => ({ feed: cachedFeed<TvFeed>(output), offsetMs: 0, connected: false }))
  const handler = useRef(onCommand)
  handler.current = onCommand

  useEffect(() => {
    let stopped = false
    let events: EventSource | null = null
    let retry: ReturnType<typeof setTimeout> | undefined
    let key = loadKey(output)

    const accept = (feed: TvFeed, sentAt: number) => {
      if (stopped) return
      // Half the round trip is the best guess at how stale `serverNow` is.
      const offsetMs = feed.serverNow + (Date.now() - sentAt) / 2 - Date.now()
      cacheFeed(output, feed)
      setState({ feed, offsetMs, connected: true })
    }

    const refresh = async () => {
      if (!key) return
      const sentAt = Date.now()
      try {
        accept(await tvFeed(key), sentAt)
      } catch (error) {
        if (error instanceof ApiError && error.status === 404) {
          // The server no longer knows this TV: start again as a new one.
          forgetKey(output)
          key = undefined
          events?.close()
          void connect()
        } else if (!stopped) setState((s) => ({ ...s, connected: false }))
      }
    }

    const connect = async () => {
      const sentAt = Date.now()
      try {
        const size = { width: window.screen.width * devicePixelRatio, height: window.screen.height * devicePixelRatio }
        const result = await tvHello({ key, hardware: hardwareId(), output, width: Math.round(size.width), height: Math.round(size.height) })
        key = result.key
        saveKey(output, key)
        accept(result.feed, sentAt)
      } catch {
        if (stopped) return
        setState((s) => ({ ...s, connected: false }))
        retry = setTimeout(() => void connect(), 5000)
        return
      }
      if (stopped) return
      events = new EventSource(`/api/tv/events?key=${encodeURIComponent(key)}`)
      events.addEventListener('changed', () => void refresh())
      events.addEventListener('command', (event) => handler.current(JSON.parse((event as MessageEvent<string>).data) as Command))
      // The browser reconnects by itself; when it does, catch up on what was missed.
      events.onopen = () => void refresh()
      events.onerror = () => !stopped && setState((s) => ({ ...s, connected: false }))
    }

    void connect()
    // A safety net in case a change message was lost on a poor connection.
    const poll = setInterval(() => void refresh(), 60_000)
    return () => {
      stopped = true
      clearInterval(poll)
      clearTimeout(retry)
      events?.close()
    }
  }, [output])

  return state
}
