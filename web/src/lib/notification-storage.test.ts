import { afterEach, describe, expect, it, vi } from 'vitest'
import { readTenantNotifications, writeTenantNotifications } from './notification-storage'

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('tenant notification storage', () => {
  it('keeps notification history isolated across tenant and actor switches', () => {
    const values = new Map<string, string>()
    vi.stubGlobal('localStorage', {
      getItem: (key: string) => values.get(key) ?? null,
      setItem: (key: string, value: string) => values.set(key, value),
    })
    const event = { id: 'event-1', type: 'notification', title: 'New request', message: 'Review a request', occurred_at: '2026-10-16T12:00:00Z' } as const

    writeTenantNotifications('/s/acme::alice', [event])

    expect(readTenantNotifications('/s/acme::alice')).toEqual([event])
    expect(readTenantNotifications('/s/other::alice')).toEqual([])
    expect(readTenantNotifications('/s/acme::bob')).toEqual([])
  })

  it('treats corrupt or unavailable storage as empty', () => {
    vi.stubGlobal('localStorage', { getItem: () => '{' })
    expect(readTenantNotifications('/s/acme::alice')).toEqual([])
    vi.stubGlobal('localStorage', { getItem: () => { throw new Error('blocked') } })
    expect(readTenantNotifications('/s/acme::alice')).toEqual([])
  })
})
