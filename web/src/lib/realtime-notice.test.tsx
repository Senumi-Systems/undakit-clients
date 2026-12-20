// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, renderHook } from '@testing-library/react'
import { isRealtimeDown, useRealtimeDownNotice } from './realtime'
import type { RealtimeConnectionState } from '@/types/api'

describe('isRealtimeDown', () => {
  it.each([
    ['connected', false],
    ['connecting', false],
    ['reconnecting', true],
    ['degraded', true],
    ['offline', true],
    ['unauthorized', true],
    ['closed', true],
  ] as Array<[RealtimeConnectionState['state'], boolean]>)('%s is down: %s', (state, down) => {
    expect(isRealtimeDown({ state })).toBe(down)
  })
})

describe('useRealtimeDownNotice', () => {
  beforeEach(() => vi.useFakeTimers())
  afterEach(() => {
    cleanup()
    vi.useRealTimers()
  })

  it.each([
    ['connecting', false],
    ['connected', false],
  ] as Array<[RealtimeConnectionState['state'], boolean]>)('shows nothing while %s', (state) => {
    const { result } = renderHook(({ value }) => useRealtimeDownNotice(value), { initialProps: { value: { state } } })
    act(() => vi.advanceTimersByTime(60_000))
    expect(result.current).toBe(false)
  })

  it('stays hidden for a brief drop and shows after 5 s down', () => {
    const { result, rerender } = renderHook(({ value }) => useRealtimeDownNotice(value), { initialProps: { value: { state: 'reconnecting' } as RealtimeConnectionState } })
    expect(result.current).toBe(false)
    act(() => vi.advanceTimersByTime(4_999))
    expect(result.current).toBe(false)
    act(() => vi.advanceTimersByTime(1))
    expect(result.current).toBe(true)
    rerender({ value: { state: 'connected' } })
    expect(result.current).toBe(false)
  })

  it('starts a fresh grace period on each outage', () => {
    const { result, rerender } = renderHook(({ value }) => useRealtimeDownNotice(value), { initialProps: { value: { state: 'offline' } as RealtimeConnectionState } })
    act(() => vi.advanceTimersByTime(5_000))
    expect(result.current).toBe(true)
    rerender({ value: { state: 'connected' } })
    rerender({ value: { state: 'closed' } })
    expect(result.current).toBe(false)
    act(() => vi.advanceTimersByTime(4_000))
    expect(result.current).toBe(false)
    act(() => vi.advanceTimersByTime(1_000))
    expect(result.current).toBe(true)
  })
})
