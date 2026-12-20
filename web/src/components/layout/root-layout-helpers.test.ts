import { describe, expect, it } from 'vitest'
import { formatRealtimeNotificationMessage, formatRealtimeNotificationTitle, getRootRealtimeBadge, mergeRealtimeNotification, shellVisibilityClasses } from './root-layout-helpers'

describe('root layout realtime helpers', () => {
  it('maps realtime states to the header badge copy', () => {
    expect(getRootRealtimeBadge({ state: 'connected' })).toEqual({
      label: 'Realtime connected',
      variant: 'default',
      detail: 'Live data is connected',
    })
    expect(getRootRealtimeBadge({ state: 'reconnecting' })).toEqual({
      label: 'Realtime reconnecting',
      variant: 'outline',
      detail: 'Live data is reconnecting',
    })
  })

  it('derives notification title and message fallbacks', () => {
    expect(formatRealtimeNotificationTitle({ type: 'notification', title: 'Updated' })).toBe('Updated')
    expect(formatRealtimeNotificationTitle({ type: 'notification', doc_name: 'SO-1' })).toBe('SO-1')
    expect(formatRealtimeNotificationTitle({ type: 'notification' })).toBe('notification')
    expect(formatRealtimeNotificationMessage({ message: 'Saved' })).toBe('Saved')
    expect(formatRealtimeNotificationMessage({ doctype: 'Sales Order' })).toBe('Sales Order')
    expect(formatRealtimeNotificationMessage({})).toBe('Update received')
  })

  it('groups one config activation into one actionable workspace update', () => {
    const first = { id: 'evt-1', type: 'notification', site: 'demo', doc_name: 'cv-2', doctype: 'Table', payload: { source: 'config_activation' } } as const
    const second = { id: 'evt-2', type: 'notification', site: 'demo', doc_name: 'cv-2', doctype: 'Reservation', payload: { source: 'config_activation' } } as const
    const one = mergeRealtimeNotification([], first)
    const two = mergeRealtimeNotification(one.items, second)
    expect(one.isNew).toBe(true)
    expect(two.isNew).toBe(false)
    expect(two.items).toHaveLength(1)
    expect(two.items[0].title).toBe('New workspace records available')
    expect(two.items[0].message).toContain('Table and Reservation')
  })
})

describe('shell visibility breakpoints', () => {
  it.each([
    ['standard screens', false, { sidebar: 'hidden @min-[1024px]/app:flex @min-[1024px]/app:relative @min-[1024px]/app:z-auto', sheet: '@min-[1024px]/app:hidden', menuButton: '@min-[1024px]/app:hidden', desktopTopBar: '@min-[761px]/app:flex', mobileTopBar: '@min-[761px]/app:hidden' }],
    ['register screens hide the workspace chrome at every width', true, { sidebar: 'hidden', sheet: 'hidden', menuButton: 'hidden', desktopTopBar: 'hidden', mobileTopBar: 'hidden' }],
  ])('%s', (_name, compact, expected) => {
    expect(shellVisibilityClasses(compact)).toEqual(expected)
  })
})
