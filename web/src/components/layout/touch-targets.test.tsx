// @vitest-environment jsdom
import { cleanup, render, screen, within } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { createMemoryHistory, createRootRoute, createRouter, Outlet, RouterProvider } from '@tanstack/react-router'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { ModuleGroup, NavigationConfig } from '@/types/api'
import { navigationQueryKey } from '@/lib/api/system'
import { Breadcrumbs } from './Breadcrumbs'
import { MobileBottomBar } from './MobileBottomBar'
import { NotificationTrigger } from './NotificationsPopover'
import { Sidebar } from './Sidebar'
import { AccountButton, KeyboardShortcutsButton } from './TopBarChrome'
import { WorkspaceNavigatorIconButton } from './WorkspaceNavigator'

vi.setConfig({ testTimeout: 20_000 })
afterEach(cleanup)

const doctype = (name: string) => ({ name, resource_name: name.toLowerCase().replace(/ /g, '-'), label: name, is_child: false })
const pos: ModuleGroup = { module: 'POS', label: 'POS', doctypes: ['Register', 'Sale'].map(doctype) }
const sell = { name: 'Sell', label: 'Sell', route: '/sell', type: 'register', module: 'POS' }
const navigation = { modules: [pos], views: [sell], branding: { app_name: 'Shop', primary_color: '#000' }, user: { name: 'u', full_name: 'U', email: 'u@x', roles: [] }, admin_capabilities: [] } as unknown as NavigationConfig

async function mount(ui: React.ReactNode, ready: 'button' | 'navigation' | 'link' = 'button') {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  client.setQueryData(navigationQueryKey(), navigation)
  client.setQueryData(['page-manifests'], [])
  const router = createRouter({ routeTree: createRootRoute({ component: () => <>{ui}<Outlet /></> }), history: createMemoryHistory({ initialEntries: ['/'] }) })
  render(<QueryClientProvider client={client}><RouterProvider router={router} /></QueryClientProvider>)
  await screen.findAllByRole(ready, {}, { timeout: 5000 })
}

// A control reaches 48px when a class sets min height/size to 12 (3rem) unconditionally or under `touch:`.
const reaches48 = (el: Element) => /(^|\s)(touch:)?(min-h-12|min-h-\[52px\]|h-12|size-12)(\s|$)/.test(el.className.toString())

describe('app chrome touch targets', () => {
  it('notifications trigger grows to 44px on touch (icon button spec)', () => {
    render(<NotificationTrigger unreadCount={0} />)
    expect(screen.getByRole('button', { name: 'Notifications' }).className).toContain('touch:size-11')
  })

  it('keeps desktop-pointer density: notifications take the 32px icon-button size', () => {
    render(<NotificationTrigger unreadCount={0} />)
    expect(screen.getByRole('button', { name: 'Notifications' }).className).toContain('size-8')
  })

  it('the account avatar is a 44px touch target around a 32px circle', () => {
    render(<AccountButton />)
    const button = screen.getByRole('button', { name: /Account menu/ })
    expect(button.className).toContain('touch:size-11')
    expect(button.className).toContain('size-8')
    expect(button.querySelector('span')?.className).toContain('size-8')
  })

  it('header icon buttons carry no border class', () => {
    render(<><NotificationTrigger unreadCount={0} /><KeyboardShortcutsButton /><WorkspaceNavigatorIconButton /></>)
    for (const el of [screen.getByRole('button', { name: 'Notifications' }), screen.getByRole('button', { name: 'Keyboard shortcuts' }), screen.getByRole('button', { name: 'Search' })]) {
      expect(/(^|\s)border(\s|$)/.test(el.className.toString()), el.getAttribute('aria-label') ?? 'select').toBe(false)
    }
  })

  it('the phone back link grows to 48px on touch', async () => {
    await mount(<Breadcrumbs items={[{ label: 'Sell', to: '/pos' }, { label: 'Receipt' }]} />, 'link')
    const link = screen.getByRole('link', { name: 'Back to Sell' })
    expect(/touch:min-h-12/.test(link.className)).toBe(true)
  })

  it('every bottom bar control is at least 48px high at all times', async () => {
    await mount(<MobileBottomBar navigation={{ ...navigation, supported_capabilities: ['requests.inbox.v2'] }} modules={navigation.modules} visible />)
    const bar = await screen.findByRole('navigation', { name: 'Main' })
    const controls = [...within(bar).queryAllByRole('link'), ...within(bar).queryAllByRole('button')]
    expect(controls).toHaveLength(5)
    for (const el of controls) expect(reaches48(el), el.textContent || el.getAttribute('aria-label') || '').toBe(true)
  })

  it.each([['rail', false], ['phone sheet', true]])('every sidebar control (%s) is at least 48px on touch', async (_name, mobile) => {
    await mount(<Sidebar mobile={mobile} modulesOverride={navigation.modules} />)
    const side = (await screen.findByRole('link', { name: 'Sell' })).closest('aside, div[data-sidebar], nav') as HTMLElement
    const root = side.closest('aside') ?? document.body
    const controls = [...root.querySelectorAll('a[href], button')].filter((el) => !el.closest('[aria-hidden="true"]'))
    // The Home row is gone and the sidebar holds fewer controls than before.
    expect(controls.length).toBeGreaterThan(3)
    const short = controls.filter((el) => !reaches48(el)).map((el) => el.getAttribute('aria-label') ?? el.textContent?.trim().slice(0, 30))
    expect(short).toEqual([])
  })
})
