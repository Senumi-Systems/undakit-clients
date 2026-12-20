// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, renderHook } from '@testing-library/react'
import { clearAppRoots, stubAppWidth } from '@/test/app-root-width'
import { isSplitWidth, parseCreateOn, parseRecordListSearch, parseRecordParam, useSplitView } from './record-panel-route'

afterEach(() => {
  cleanup()
  clearAppRoots()
  vi.unstubAllGlobals()
})

describe('parseRecordParam', () => {
  it.each([
    { name: 'a record name', value: 'S-0425', expected: 'S-0425' },
    { name: 'a ULID-length name', value: '01HZX8Q3V5J2K4M6N8P0R2T4V6', expected: '01HZX8Q3V5J2K4M6N8P0R2T4V6' },
    { name: 'a missing value', value: undefined, expected: undefined },
    { name: 'an empty string', value: '', expected: undefined },
    { name: 'padded whitespace', value: ' S-0425 ', expected: undefined },
    { name: 'a number', value: 425, expected: undefined },
    { name: 'an overlong name', value: 'x'.repeat(141), expected: undefined },
  ])('$name', ({ value, expected }) => {
    expect(parseRecordParam(value)).toBe(expected)
  })
})

describe('isSplitWidth', () => {
  it.each([
    { width: 390, split: false },
    { width: 1279, split: false },
    { width: 1280, split: true },
    { width: 1440, split: true },
  ])('$width px splits: $split', ({ width, split }) => {
    expect(isSplitWidth(width)).toBe(split)
  })
})

describe('useSplitView', () => {
  it.each([
    { width: 390, split: false },
    { width: 1100, split: false },
    { width: 1280, split: true },
  ])('reads the app root width: $width px splits: $split', ({ width, split }) => {
    stubAppWidth(width)
    const { result } = renderHook(() => useSplitView())
    expect(result.current).toBe(split)
  })

  it('follows the app root when it resizes (ResizeObserver)', () => {
    let notify: () => void = () => {}
    const observe = vi.fn()
    const disconnect = vi.fn()
    vi.stubGlobal('ResizeObserver', class {
      constructor(callback: () => void) { notify = callback }
      observe = observe
      disconnect = disconnect
      unobserve() {}
    })
    stubAppWidth(1000)
    const { result, unmount } = renderHook(() => useSplitView())
    expect(result.current).toBe(false)
    expect(observe).toHaveBeenCalledWith(document.querySelector('[data-app-root]'))
    act(() => {
      document.querySelector<HTMLElement>('[data-app-root]')?.remove()
      stubAppWidth(1400)
      notify()
    })
    expect(result.current).toBe(true)
    unmount()
    expect(disconnect).toHaveBeenCalled()
  })

  it('falls back to the window width when no app root is mounted', () => {
    const innerWidth = window.innerWidth
    try {
      window.innerWidth = 1440
      const { result } = renderHook(() => useSplitView())
      expect(result.current).toBe(true)
    } finally {
      window.innerWidth = innerWidth
    }
  })
})

describe('parseRecordListSearch', () => {
  it.each([
    ['a record name', { record: 'S-1' }, { record: 'S-1' }],
    ['the new-record flag as a boolean or a string', { new: true }, { new: true }],
    ['the edit flag as the string "true" or "1"', { record: 'S-1', edit: 'true', new: '1' }, { record: 'S-1', edit: true, new: true }],
    ['nothing for malformed or false flags', { record: 'S-1', new: 'no', edit: false }, { record: 'S-1' }],
    ['nothing for a malformed record name', { record: ' S-1' }, {}],
    ['a known view name', { view: 'cards' }, { view: 'cards' }],
    ['nothing for an unknown view name', { view: 'pivot' }, {}],
  ])('reads %s', (_name, search, expected) => {
    expect(parseRecordListSearch(search)).toEqual(expected)
  })
})

describe('parseCreateOn', () => {
  it.each([
    ['a day', '2026-11-16', '2026-11-16'],
    ['a day and a time', '2026-11-16T09:00:00', '2026-11-16T09:00:00'],
    ['a day and a short time', '2026-11-16 09:30', '2026-11-16 09:30'],
    ['a malformed value', '16/11/2026', undefined],
    ['a value with a script in it', '2026-11-16<script>', undefined],
    ['a number', 20261116, undefined],
  ])('keeps %s only when it is a day or day and time', (_name, value, expected) => {
    expect(parseCreateOn(value)).toBe(expected)
  })

  it('reads the on param from the list search', () => {
    expect(parseRecordListSearch({ new: '1', on: '2026-11-16T10:00:00' }).on).toBe('2026-11-16T10:00:00')
  })
})
