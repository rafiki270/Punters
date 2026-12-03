import assert from 'node:assert/strict'
import { test } from 'node:test'
import { formatPrice, needsDecimals, parsePrice, scheduleState, shiftedEpoch } from '../src/index.ts'

const base = { epochMs: 0, pausedAtMs: null, mode: 'mirror' as const, ordinal: 0, count: 1 }

test('one frame never rotates', () => {
  const s = scheduleState({ ...base, durations: [20], nowMs: 999_999 })
  assert.deepEqual([s.index, s.rotating, s.remainingMs], [0, false, Infinity])
})

test('nothing to show', () => {
  assert.equal(scheduleState({ ...base, durations: [], nowMs: 5 }).index, -1)
})

test('frames follow their own durations and loop', () => {
  const at = (sec: number) => scheduleState({ ...base, durations: [10, 20, 5], nowMs: sec * 1000 })
  assert.equal(at(0).index, 0)
  assert.equal(at(9.9).index, 0)
  assert.equal(at(10).index, 1)
  assert.equal(at(29.9).index, 1)
  assert.equal(at(30).index, 2)
  assert.equal(at(35).index, 0)
  assert.equal(at(12).remainingMs, 18_000)
})

test('mirrored screens show the same frame', () => {
  const durations = [10, 10, 10]
  const a = scheduleState({ ...base, durations, nowMs: 14_000, count: 3, ordinal: 0 })
  const b = scheduleState({ ...base, durations, nowMs: 14_000, count: 3, ordinal: 2 })
  assert.equal(a.index, b.index)
})

test('spread: as many frames as screens stays still, one frame each', () => {
  const durations = [10, 10]
  const pick = (ordinal: number) =>
    scheduleState({ ...base, mode: 'spread', durations, nowMs: 77_000, count: 2, ordinal })
  assert.deepEqual([pick(0).index, pick(1).index, pick(0).rotating], [0, 1, false])
})

test('spread: more frames than screens move on together in groups', () => {
  const durations = [10, 10, 10, 10, 10]
  const pick = (sec: number, ordinal: number) =>
    scheduleState({ ...base, mode: 'spread', durations, nowMs: sec * 1000, count: 2, ordinal }).index
  assert.deepEqual([pick(0, 0), pick(0, 1)], [0, 1])
  assert.deepEqual([pick(10, 0), pick(10, 1)], [2, 3])
  // The last group is short, so the second screen wraps to the start.
  assert.deepEqual([pick(20, 0), pick(20, 1)], [4, 0])
  assert.deepEqual([pick(30, 0), pick(30, 1)], [0, 1])
})

test('pause freezes the frame', () => {
  const s = scheduleState({ ...base, durations: [10, 10], nowMs: 500_000, pausedAtMs: 12_000 })
  assert.deepEqual([s.index, s.remainingMs], [1, Infinity])
})

test('next and back land on the start of the neighbouring frame', () => {
  const input = { ...base, durations: [10, 20, 5], nowMs: 12_000 }
  const next = shiftedEpoch(input, 1)
  assert.equal(scheduleState({ ...input, epochMs: next }).index, 2)
  assert.equal(scheduleState({ ...input, epochMs: next }).remainingMs, 5000)
  const back = shiftedEpoch(input, -1)
  assert.equal(scheduleState({ ...input, epochMs: back }).index, 0)
})

test('prices', () => {
  assert.equal(parsePrice('6.50', 'GBP'), 650)
  assert.equal(parsePrice('£6,5', 'GBP'), 650)
  assert.equal(parsePrice('', 'GBP'), null)
  assert.equal(parsePrice('abc', 'GBP'), null)
  assert.equal(parsePrice('1200', 'JPY'), 1200)
  assert.equal(formatPrice(650, 'GBP', 'en-GB'), '£6.50')
  assert.equal(formatPrice(600, 'GBP', 'en-GB'), '£6')
  // A list with any pence shows them on every price, so the column lines up.
  assert.equal(needsDecimals([600, 596], 'GBP'), true)
  assert.equal(needsDecimals([600, 300], 'GBP'), false)
  assert.equal(formatPrice(600, 'GBP', 'en-GB', true), '£6.00')
})
