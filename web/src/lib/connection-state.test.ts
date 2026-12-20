import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { getConnectionStatus, recordRequestFailure, recordRequestSuccess, resetConnectionForTests, setBrowserOnline } from './connection-state'

beforeEach(() => {
  vi.useFakeTimers()
  resetConnectionForTests(true)
})

afterEach(() => {
  vi.useRealTimers()
})

describe('connection state', () => {
  it.each([
    { name: 'one failure stays online', failures: 1, expected: 'online' },
    { name: 'two failures inside 10 s go offline', failures: 2, expected: 'offline' },
  ])('$name', ({ failures, expected }) => {
    for (let i = 0; i < failures; i++) recordRequestFailure()
    expect(getConnectionStatus()).toBe(expected)
  })

  it('returns online through a short back-online confirmation', () => {
    recordRequestFailure()
    recordRequestFailure()
    expect(getConnectionStatus()).toBe('offline')
    recordRequestSuccess()
    expect(getConnectionStatus()).toBe('back')
    vi.advanceTimersByTime(3000)
    expect(getConnectionStatus()).toBe('online')
  })

  it('goes offline when the browser reports offline and back when it reports online', () => {
    setBrowserOnline(false)
    expect(getConnectionStatus()).toBe('offline')
    setBrowserOnline(true)
    expect(getConnectionStatus()).toBe('back')
  })

  it('ages failures out of the 10 second window', () => {
    recordRequestFailure()
    vi.advanceTimersByTime(10_001)
    recordRequestFailure()
    expect(getConnectionStatus()).toBe('online')
  })
})
