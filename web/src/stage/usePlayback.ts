import { type Frame, type Look, type Playlist, type Slide, buildFrames, scheduleState } from '@punters/shared'
import { useEffect, useMemo, useState } from 'react'
import type { StageData } from './Stage.tsx'

export interface Playback {
  frames: Frame[]
  /** The frame on show, or null when the screen has nothing to show. */
  frame: Frame | null
  index: number
  rotating: boolean
}

interface Input {
  data: StageData
  slides: Slide[]
  playlist: Playlist | null
  /** This screen's place among the screens sharing the playlist, and how many share it. */
  ordinal: number
  count: number
  portrait: boolean
  /** Server time minus this device's time, so every screen keeps the same clock. */
  offsetMs: number
  look?: Look
}

/**
 * Works out what a screen shows right now and wakes up when that changes.
 * The TV and every preview in the admin use this same hook, which is why a
 * preview is always what the TV shows.
 */
export function usePlayback({ data, slides, playlist, ordinal, count, portrait, offsetMs, look }: Input): Playback {
  const [now, setNow] = useState(() => Date.now() + offsetMs)
  const frames = useMemo(
    () => buildFrames(slides, { sections: data.sections, items: data.items, portrait, look: look ?? data.venue.look }, now),
    // `now` matters only when a temporary slide runs out; see the timer below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [slides, data.sections, data.items, data.venue.look, look, portrait, Math.floor(now / 1000)],
  )
  const state = scheduleState({
    durations: frames.map((f) => f.durationSec),
    epochMs: playlist?.epochMs ?? 0,
    nowMs: now,
    pausedAtMs: playlist?.pausedAtMs ?? null,
    mode: playlist?.mode ?? 'mirror',
    ordinal,
    count,
  })
  const nextExpiry = Math.min(...slides.flatMap((s) => (s.expiresAt !== null && s.expiresAt > now ? [s.expiresAt - now] : [])), Infinity)

  useEffect(() => {
    // Sleep until the picture changes: the next frame, or a temporary slide ending.
    const wait = Math.min(state.remainingMs, nextExpiry, 60_000)
    const timer = setTimeout(() => setNow(Date.now() + offsetMs), Math.max(40, wait + 15))
    return () => clearTimeout(timer)
  }, [state.remainingMs, state.index, nextExpiry, offsetMs, now])

  // New data or a nudge from the admin (next, pause) must show at once.
  useEffect(() => setNow(Date.now() + offsetMs), [playlist?.epochMs, playlist?.pausedAtMs, slides, offsetMs])

  return { frames, frame: frames[state.index] ?? null, index: state.index, rotating: state.rotating }
}
