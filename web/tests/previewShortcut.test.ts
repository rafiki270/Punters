import assert from 'node:assert/strict'
import { test } from 'node:test'
import { screenForSpace } from '../src/admin/previewShortcut.ts'

const space = { key: ' ', altKey: false, ctrlKey: false, metaKey: false, shiftKey: false, repeat: false, defaultPrevented: false, isComposing: false }

test('Space previews the selected or keyboard-focused TV', () => {
  assert.equal(screenForSpace(space, 'two', undefined, true, false), 'two')
  assert.equal(screenForSpace(space, 'two', 'three', false, false), 'three')
  assert.equal(screenForSpace(space, undefined, undefined, true, false), undefined)
})

test('Space in another control or modal and modified or repeated keys stay with the browser', () => {
  assert.equal(screenForSpace(space, 'two', undefined, false, false), undefined)
  assert.equal(screenForSpace(space, 'two', 'two', false, true), undefined)
  for (const override of [{ key: 'Enter' }, { shiftKey: true }, { metaKey: true }, { ctrlKey: true }, { altKey: true },
    { repeat: true }, { isComposing: true }, { defaultPrevented: true }]) {
    assert.equal(screenForSpace({ ...space, ...override }, 'two', 'two', false, false), undefined)
  }
})
