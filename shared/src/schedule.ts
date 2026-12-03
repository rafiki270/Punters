/**
 * Which frame a screen shows right now. A pure function of the playlist, its
 * start time and the clock, so every screen works it out alone and they all
 * agree: no messages between screens, nothing to drift.
 */

export interface ScheduleInput {
  /** Seconds each frame is shown for. */
  durations: number[]
  epochMs: number
  nowMs: number
  /** When set, the clock is frozen at this moment. */
  pausedAtMs: number | null
  mode: 'mirror' | 'spread'
  /** This screen's place among the screens sharing the playlist, from 0. */
  ordinal: number
  /** How many screens share the playlist. */
  count: number
}

export interface ScheduleState {
  /** Frame to show, or -1 when there is nothing to show. */
  index: number
  /** Milliseconds until the picture changes. Infinity when it never does. */
  remainingMs: number
  /** True when the screen changes over time. */
  rotating: boolean
}

interface Step {
  /** Frame for the first screen in this step. */
  first: number
  ms: number
}

/**
 * The timeline as steps. Mirrored screens step through frames one at a time.
 * Spread screens step through groups of `count` frames, each screen taking the
 * next frame along, and a group lasts as long as its longest frame.
 */
export function steps(durations: number[], mode: 'mirror' | 'spread', count: number): Step[] {
  const ms = (i: number) => Math.max(1, Math.floor(durations[i] ?? 1)) * 1000
  const total = durations.length
  if (total === 0) return []
  const width = mode === 'spread' ? Math.max(1, count) : 1
  // Everything is on show at once: nothing needs to move.
  if (total <= width) return [{ first: 0, ms: Infinity }]
  const out: Step[] = []
  for (let first = 0; first < total; first += width) {
    let longest = 0
    for (let k = 0; k < width && first + k < total; k++) longest = Math.max(longest, ms(first + k))
    out.push({ first, ms: longest })
  }
  return out
}

export function scheduleState(input: ScheduleInput): ScheduleState {
  const total = input.durations.length
  if (total === 0) return { index: -1, remainingMs: Infinity, rotating: false }
  const timeline = steps(input.durations, input.mode, input.count)
  const offset = input.mode === 'spread' ? input.ordinal : 0
  if (timeline.length === 1) {
    return { index: offset % total, remainingMs: Infinity, rotating: false }
  }
  const cycleMs = timeline.reduce((sum, s) => sum + s.ms, 0)
  const now = input.pausedAtMs ?? input.nowMs
  let t = (((now - input.epochMs) % cycleMs) + cycleMs) % cycleMs
  for (const step of timeline) {
    if (t < step.ms) {
      return {
        index: (step.first + offset) % total,
        remainingMs: input.pausedAtMs === null ? step.ms - t : Infinity,
        rotating: true,
      }
    }
    t -= step.ms
  }
  return { index: offset % total, remainingMs: Infinity, rotating: true }
}

/**
 * New start time that jumps the playlist to its next (or previous) step now.
 * Used by the Next and Back buttons.
 */
export function shiftedEpoch(input: Omit<ScheduleInput, 'ordinal'>, direction: 1 | -1): number {
  const timeline = steps(input.durations, input.mode, input.count)
  if (timeline.length <= 1) return input.epochMs
  const cycleMs = timeline.reduce((sum, s) => sum + s.ms, 0)
  const now = input.pausedAtMs ?? input.nowMs
  let t = (((now - input.epochMs) % cycleMs) + cycleMs) % cycleMs
  let at = 0
  for (let i = 0; i < timeline.length; i++) {
    const step = timeline[i]!
    if (t < step.ms) {
      at = i
      break
    }
    t -= step.ms
  }
  const target = (at + direction + timeline.length) % timeline.length
  let targetStart = 0
  for (let i = 0; i < target; i++) targetStart += timeline[i]!.ms
  // Choose the epoch so that `now` lands exactly on the start of the target step.
  return now - targetStart
}
