// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { renderToStaticMarkup } from 'react-dom/server'
import { createMemoryHistory, createRootRoute, createRouter, Outlet, RouterProvider } from '@tanstack/react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { RealtimeEvent } from '@/lib/realtime'
import { useUIStore } from '@/lib/ui-store'
import { NotificationTrigger, NotificationsMenu } from './NotificationsPopover'

afterEach(() => {
  cleanup()
  useUIStore.setState({ topMenu: null })
})

const handlers = {
  onMarkAllRead: vi.fn(),
  onMarkRead: vi.fn(),
}

const expense: RealtimeEvent = {
  id: 'expense-1',
  type: 'notification',
  title: 'Expense updated',
  message: 'Expense EXPE-0012 changed',
  occurred_at: '2026-10-03T09:00:00Z',
  action: { label: 'Open expense', href: '/workspace/Expense/EXPE-0012' },
}

const mention: RealtimeEvent = { ...expense, id: 'mention-1', type: 'mention', title: 'Mercy mentioned you' }

beforeEach(() => {
  handlers.onMarkAllRead.mockClear()
  handlers.onMarkRead.mockClear()
})

/** Renders the open panel. Its footer links with the router, so a router wraps it. */
async function renderPanel(notifications: RealtimeEvent[], unreadCount: number) {
  useUIStore.setState({ topMenu: 'notifications' })
  const router = createRouter({ routeTree: createRootRoute({ component: () => <><NotificationsMenu placement="desktop" notifications={notifications} unreadCount={unreadCount} onMarkAllRead={handlers.onMarkAllRead} onMarkRead={handlers.onMarkRead} /><Outlet /></> }), history: createMemoryHistory({ initialEntries: ['/'] }) })
  render(<RouterProvider router={router} />)
  return screen.findByRole('dialog', { name: 'Notifications' })
}

describe('workspace notifications', () => {
  it('marks unread with a dot, not a count, and labels the bell with the count', () => {
    const markup = renderToStaticMarkup(<><NotificationTrigger unreadCount={12} /><NotificationTrigger unreadCount={12} /></>)

    expect(markup.match(/aria-label="Notifications, 12 unread"/g)).toHaveLength(2)
    expect(markup.match(/bg-ws-red/g)).toHaveLength(2)
    expect(markup).not.toContain('>9+<')
  })

  it('shows the header, Mark all as read when something is unread, and the Unread tab with its count', async () => {
    const panel = await renderPanel([expense], 1)

    expect(within(panel).getByText('Notifications', { selector: 'strong' })).toBeTruthy()
    expect(within(panel).getByRole('button', { name: 'Mark all as read' })).toBeTruthy()
    expect(within(panel).getByRole('tab', { name: 'Unread 1' })).toBeTruthy()
    expect(within(panel).getByText('Expense updated')).toBeTruthy()
  })

  it('keeps the panel a fixed height and scrolls its notification list without moving the header or footer', async () => {
    const panel = await renderPanel(Array.from({ length: 24 }, (_, index) => ({ ...expense, id: `expense-${index}` })), 24)
    expect(panel.className).toContain('h-[min(560px,calc(100dvh-4rem))]')
    expect(panel.className).toContain('overflow-hidden')
    const list = panel.querySelector('.overflow-y-auto')
    expect(list).not.toBeNull()
    expect(within(panel).getByRole('tablist', { name: 'Show' })).toBeTruthy()
    expect(within(panel).getByText(/Kept for 30 days/)).toBeTruthy()
  })

  it('hides Mark all as read when nothing is unread, and keeps the Unread tab with 0', async () => {
    const panel = await renderPanel([{ ...expense, read: true }], 0)

    expect(within(panel).queryByRole('button', { name: 'Mark all as read' })).toBeNull()
    expect(within(panel).getByRole('tab', { name: 'Unread 0' })).toBeTruthy()
    expect(within(panel).getByText('Expense updated')).toBeTruthy()
  })

  it('shows the caught-up title on the Unread tab when none remain', async () => {
    const panel = await renderPanel([{ ...expense, read: true }], 0)
    fireEvent.click(within(panel).getByRole('tab', { name: 'Unread 0' }))
    expect(within(panel).getByText('You’re all caught up')).toBeTruthy()
  })

  it('filters to unread items', async () => {
    const panel = await renderPanel([expense, { ...expense, id: 'expense-2', title: 'Done already', read: true }], 1)
    expect(within(panel).getByText('Done already')).toBeTruthy()

    fireEvent.click(within(panel).getByRole('tab', { name: 'Unread 1' }))
    expect(within(panel).queryByText('Done already')).toBeNull()
    expect(within(panel).getByText('Expense updated')).toBeTruthy()
    expect(within(panel).getByRole('img', { name: 'Unread' })).toBeTruthy()
  })

  it('the Mentions tab shows only mention items', async () => {
    const panel = await renderPanel([expense, mention], 2)
    fireEvent.click(within(panel).getByRole('tab', { name: 'Mentions' }))
    expect(within(panel).getByText('Mercy mentioned you')).toBeTruthy()
    expect(within(panel).queryByText('Expense updated')).toBeNull()
  })

  it('clicking an unread item marks it read by reference', async () => {
    const panel = await renderPanel([expense], 1)
    fireEvent.click(within(panel).getByRole('button', { name: /Expense updated/ }))
    expect(handlers.onMarkRead).toHaveBeenCalledWith(expense)
  })

  it('the bell reports aria-expanded and the panel is a labelled dialog', async () => {
    await renderPanel([expense], 1)
    const bell = screen.getByRole('button', { name: 'Notifications, 1 unread' })
    expect(bell.getAttribute('aria-expanded')).toBe('true')
    expect(bell.getAttribute('aria-haspopup')).toBe('dialog')
  })
})
