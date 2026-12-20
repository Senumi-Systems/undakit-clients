// @vitest-environment jsdom
import { describe, expect, it } from 'vitest'
import { quickEntryRowVisible, recordCreateAction } from './record-create'

describe('recordCreateAction', () => {
  it.each([
    [{ canCreate: true, canQuickCreate: true, compact: false, touchPhone: false }, 'Sale', 'quick_entry'],
    [{ canCreate: true, canQuickCreate: false, compact: false, touchPhone: false }, 'Sale', 'new_form'],
    [{ canCreate: true, canQuickCreate: true, compact: false, touchPhone: true }, 'Sale', 'new_form'],
    [{ canCreate: false, canQuickCreate: true, compact: false, touchPhone: true }, 'Sale', null],
    [{ canCreate: false, canQuickCreate: true, compact: false, touchPhone: false }, 'Sale', null],
    [{ canCreate: true, canQuickCreate: true, compact: true, touchPhone: false }, 'Sale', null],
    [{ canCreate: true, canQuickCreate: true, compact: false, touchPhone: false }, 'Other', null],
  ] as const)('%o for %s -> %s', (access, requested, want) => {
    expect(recordCreateAction(requested, 'Sale', access)).toBe(want)
  })
})

describe('quickEntryRowVisible', () => {
  it('is false when there is no row or the row has no box on screen', () => {
    expect(quickEntryRowVisible(undefined)).toBe(false)
    const hidden = document.createElement('tr')
    hidden.getClientRects = () => ({ length: 0 }) as DOMRectList
    expect(quickEntryRowVisible(hidden)).toBe(false)
  })

  it('is true when the row is laid out', () => {
    const shown = document.createElement('tr')
    shown.getClientRects = () => ({ length: 1 }) as DOMRectList
    expect(quickEntryRowVisible(shown)).toBe(true)
  })
})
