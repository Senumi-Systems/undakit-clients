// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { readLastReport, writeLastReport } from './insights-last-report'

afterEach(() => {
  vi.restoreAllMocks()
  window.localStorage.clear()
})

describe('last-opened Insights report', () => {
  it('remembers the report written and reads it back', () => {
    writeLastReport('pos_insights')
    expect(readLastReport()).toBe('pos_insights')
  })

  it('reads nothing when none was written', () => {
    expect(readLastReport()).toBeNull()
  })

  it('does not throw when storage is blocked, and remembers nothing', () => {
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('blocked') })
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => { throw new Error('blocked') })
    expect(() => { writeLastReport('pos_insights') }).not.toThrow()
    expect(readLastReport()).toBeNull()
  })
})
