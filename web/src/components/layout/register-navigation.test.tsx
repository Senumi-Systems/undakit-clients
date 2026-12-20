// @vitest-environment jsdom
import { cleanup, render, screen, within } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { createMemoryHistory, createRootRoute, createRoute, createRouter, Outlet, RouterProvider } from '@tanstack/react-router'
import { afterEach, describe, expect, it, vi, beforeEach } from 'vitest'
import type { ModuleGroup, NavigationConfig } from '@/types/api'
import { navigationQueryKey } from '@/lib/api/system'
import { MobileBottomBar } from './MobileBottomBar'
import { Sidebar } from './Sidebar'
import { MenuDrawerPanel } from './MenuDrawer'
import ModuleOverviewPage from '@/routes/workspace/module-overview'
import { useUIStore } from '@/lib/ui-store'

// The phone menu is a drawer; it renders only while the UI store has it open.
beforeEach(() => useUIStore.setState({ sidebarOpen: true }))

const doctype = (name: string) => ({ name, resource_name: name.toLowerCase().replace(/ /g, '-'), label: name, is_child: false })
const pos: ModuleGroup = { module: 'POS', label: 'POS', doctypes: ['Register', 'Sale', 'Shift'].map(doctype) }
const stock: ModuleGroup = { module: 'Inventory', label: 'Inventory', doctypes: ['Item', 'Location'].map(doctype) }
const sell = { name: 'Sell', label: 'Sell', route: '/sell', type: 'register', module: 'POS' }
const navigation = (views: NavigationConfig['views'] = [sell]) => ({ modules: [pos, stock], views, branding: { app_name: 'Shop', primary_color: '#000' }, user: { name: 'u', full_name: 'U', email: 'u@x', roles: [] }, admin_capabilities: [] }) as NavigationConfig

async function mount(ui: (nav: NavigationConfig) => React.ReactNode, nav: NavigationConfig, hub?: string) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  client.setQueryData(navigationQueryKey(), nav)
  client.setQueryData(['page-manifests'], [])
  const root = createRootRoute({ component: () => <>{ui(nav)}<Outlet /></> })
  const tree = hub ? root.addChildren([createRoute({ getParentRoute: () => root, path: '/module/$module', component: ModuleOverviewPage })]) : root
  const router = createRouter({ routeTree: tree, history: createMemoryHistory({ initialEntries: [hub ? `/module/${hub}` : '/'] }) })
  render(<QueryClientProvider client={client}><RouterProvider router={router} /></QueryClientProvider>)
  await screen.findByRole('navigation', {}, { timeout: 2000 }).catch(() => undefined)
}

// The first mount compiles the whole sidebar tree; give it room on a loaded CI runner.
vi.setConfig({ testTimeout: 20_000 })

afterEach(cleanup)

describe('register as a row of its module', () => {
  it('lists the register as an ordinary row after the record pages, under the plain module label', async () => {
    await mount((nav) => <Sidebar modulesOverride={nav.modules} />, navigation())
    const sell = await screen.findByRole('link', { name: 'Sell' })
    expect(sell.getAttribute('href')).toBe('/workspace/sell')
    expect(sell.className).not.toContain('bg-sidebar-primary')
    expect(screen.getByRole('button', { name: 'POS' }).getAttribute('aria-expanded')).toBe('true')
    expect(screen.queryByRole('button', { name: /records/ })).toBeNull()
    const sale = screen.getByRole('link', { name: 'Sale' })
    expect(sale.compareDocumentPosition(sell) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  })

  it('keeps the plain module menu for modules without a register screen', async () => {
    await mount((nav) => <Sidebar modulesOverride={nav.modules} />, navigation([]))
    await screen.findByRole('button', { name: /Inventory/ })
    expect(screen.queryByRole('link', { name: 'Sell' })).toBeNull()
    expect(screen.getByRole('button', { name: 'POS' })).toBeTruthy()
  })

  it('lists the register in the menu drawer as a plain row after the record pages', async () => {
    await mount(() => <MenuDrawerPanel modulesOverride={[pos, stock]} />, navigation())
    const menu = await screen.findByRole('navigation', { name: 'Menu' })
    const sell = within(menu).getByRole('link', { name: 'Sell' })
    expect(sell.getAttribute('href')).toBe('/workspace/sell')
    expect(sell.className).not.toContain('bg-sidebar-primary')
    expect(within(menu).getByRole('link', { name: 'Sale' }).compareDocumentPosition(sell) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(within(menu).getByText('POS', { selector: 'div' })).toBeTruthy()
    expect(within(menu).queryByText(/POS records/)).toBeNull()
  })

  it('drawer hides a record type that shares the register label, as the sidebar does', async () => {
    const sameLabel: ModuleGroup = { module: 'POS', label: 'POS', doctypes: [doctype('Sell'), doctype('Sale')] }
    await mount(() => <MenuDrawerPanel modulesOverride={[sameLabel]} />, navigation())
    const menu = await screen.findByRole('navigation', { name: 'Menu' })
    expect(within(menu).getAllByRole('link', { name: 'Sell' })).toHaveLength(1)
    expect(within(menu).getByRole('link', { name: 'Sale' })).toBeTruthy()
  })

  it('does not offer the register when the actor catalog dropped its module', async () => {
    await mount((nav) => <Sidebar modulesOverride={[nav.modules[1]]} />, navigation())
    await screen.findByRole('link', { name: 'Item' })
    expect(screen.queryByRole('link', { name: 'Sell' })).toBeNull()
  })

  it('keeps the phone bottom bar to its fixed slots; the register is reached from the sidebar and the hub', async () => {
    await mount((nav) => <MobileBottomBar navigation={{ ...nav, supported_capabilities: ['requests.inbox.v2'] }} modules={nav.modules} visible />, navigation())
    const bar = await screen.findByRole('navigation', { name: 'Main' })
    expect(within(bar).queryByRole('link', { name: 'Sell' })).toBeNull()
    expect(within(bar).getByRole('link', { name: 'Approvals' }).className).toContain('min-h-[52px]')
  })

  it('keeps the module hub reachable, with the register first and record types under Records', async () => {
    await mount(() => null, navigation(), 'POS')
    const open = await screen.findByRole('link', { name: /Open Sell/ })
    expect(open.getAttribute('href')).toBe('/workspace/sell')
    const records = screen.getByText('Records').closest('details')
    expect(records?.open).toBe(false)
    expect(records?.textContent).toContain('Record types')
  })

  it('shows the plain hub for a module without a register', async () => {
    await mount(() => null, navigation(), 'Inventory')
    await screen.findByText('Record types')
    expect(screen.queryByRole('link', { name: /Open Sell/ })).toBeNull()
    expect(document.querySelector('details')).toBeNull()
  })
})
