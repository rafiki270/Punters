import type { Snapshot } from '@punters/shared'
import { useSyncExternalStore } from 'react'
import { ApiError, getSnapshot, rpc } from './api.ts'

export interface Toast {
  id: number
  text: string
  kind: 'error' | 'info'
}

interface State {
  snap: Snapshot | null
  /** Server time minus this device's time, for previews that keep the TVs' clock. */
  offsetMs: number
  /** Operations sent and not yet confirmed. */
  pending: number
  /** 401 from the server: a passcode is needed. */
  locked: boolean
  offline: boolean
  toasts: Toast[]
}

let state: State = { snap: null, offsetMs: 0, pending: 0, locked: false, offline: false, toasts: [] }
const listeners = new Set<() => void>()

function set(patch: Partial<State>): void {
  state = { ...state, ...patch }
  listeners.forEach((listener) => listener())
}

let toastId = 0
export function toast(text: string, kind: Toast['kind'] = 'info'): void {
  const id = ++toastId
  set({ toasts: [...state.toasts, { id, text, kind }] })
  setTimeout(() => set({ toasts: state.toasts.filter((t) => t.id !== id) }), kind === 'error' ? 7000 : 3500)
}

let loading: Promise<void> | null = null
let again = false

/** Fetches the venue afresh. Calls made while one is in flight are folded into one more. */
export function reload(): Promise<void> {
  if (loading) {
    again = true
    return loading
  }
  const sentAt = Date.now()
  loading = getSnapshot()
    .then((snap) => set({ snap, offsetMs: snap.serverNow + (Date.now() - sentAt) / 2 - Date.now(), locked: false, offline: false }))
    .catch((error: unknown) => {
      if (error instanceof ApiError && error.status === 401) set({ locked: true })
      else set({ offline: true })
    })
    .finally(() => {
      loading = null
      if (again) {
        again = false
        void reload()
      }
    })
  return loading
}

/**
 * Runs an operation. `optimistic` changes the screen at once; the server's
 * answer then replaces it. A failure is shown and the change is undone.
 */
export async function act<T = unknown>(name: string, input: unknown = {}, optimistic?: (snap: Snapshot) => Snapshot): Promise<T | undefined> {
  if (optimistic && state.snap) set({ snap: optimistic(state.snap) })
  set({ pending: state.pending + 1 })
  try {
    const result = await rpc<T>(name, input)
    await reload()
    return result
  } catch (error) {
    toast(error instanceof Error ? error.message : 'That did not work. Try again.', 'error')
    await reload()
    return undefined
  } finally {
    set({ pending: state.pending - 1 })
  }
}

let events: EventSource | null = null
let debounce: ReturnType<typeof setTimeout> | undefined

/** Starts live updates: whatever changes, on any device, shows here within a moment. */
export function connect(): void {
  if (events) return
  void reload()
  events = new EventSource('/api/events')
  events.addEventListener('changed', () => {
    clearTimeout(debounce)
    debounce = setTimeout(() => void reload(), 80)
  })
  events.onopen = () => void reload()
  events.onerror = () => {
    // A locked server refuses the stream; stop hammering it until the passcode is in.
    if (state.locked) disconnect()
  }
}

export function disconnect(): void {
  events?.close()
  events = null
}

const subscribe = (listener: () => void) => {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

export function useStore(): State {
  return useSyncExternalStore(subscribe, () => state)
}

/** The venue. Only call below the point where the app has loaded it. */
export function useVenue(): Snapshot {
  const { snap } = useStore()
  if (!snap) throw new Error('The venue is not loaded yet')
  return snap
}
