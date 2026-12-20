// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { createMemoryHistory, createRootRoute, createRouter, RouterProvider } from '@tanstack/react-router'
import { afterEach, describe, expect, it, vi, beforeEach } from 'vitest'
import type { ModuleGroup, NavigationConfig } from '@/types/api'
import { navigationQueryKey } from '@/lib/api/system'
import { designIconPaths } from '@/components/ui/design-icons'
import { useUIStore } from '@/lib/ui-store'
import { MenuDrawerPanel } from './MenuDrawer'
import { Sidebar } from './Sidebar'

// The phone menu is a drawer; it renders only while the UI store has it open.
beforeEach(() => useUIStore.setState({ sidebarOpen: true }))

vi.mock('@/lib/api/requests', async (original) => ({ ...await original<typeof import('@/lib/api/requests')>(), fetchRequests: vi.fn().mockResolvedValue({ items: [], next_cursor: null }) }))

const sales: ModuleGroup = {
  module: 'Sales',
  label: 'Sales',
  doctypes: [
    { name: 'Customer', resource_name: 'Customer', label: 'Customer', is_child: false, icon: 'truck' },
    { name: 'Invoice', resource_name: 'Invoice', label: 'Invoice', is_child: false },
  ],
} as unknown as ModuleGroup

// A second module keeps the navigation grouped: one module alone is shown flat, without group headers.
const stock: ModuleGroup = {
  module: 'Stock',
  label: 'Stock',
  doctypes: [{ name: 'Item', resource_name: 'Item', label: 'Item', is_child: false }],
} as unknown as ModuleGroup

function mount(path = '/workspace/Customer') {
  const navigation = {
    modules: [sales, stock], views: [], branding: { app_name: 'Shop', primary_color: '#000' },
    user: { name: 'u', full_name: 'U', email: 'u@x', roles: [] }, admin_capabilities: [],
    supported_capabilities: ['requests.inbox.v2'],
  } as unknown as NavigationConfig
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: Infinity } } })
  client.setQueryData(navigationQueryKey(), navigation)
  client.setQueryData(['page-manifests'], [])
  const router = createRouter({
    routeTree: createRootRoute({
      component: () => (
        <>
          <Sidebar modulesOverride={[sales, stock]} />
          <MenuDrawerPanel modulesOverride={[sales, stock]} />
        </>
      ),
    }),
    history: createMemoryHistory({ initialEntries: [path] }),
  })
  render(<QueryClientProvider client={client}><RouterProvider router={router} /></QueryClientProvider>)
}

afterEach(() => {
  cleanup()
  useUIStore.setState({ sidebarCollapsed: false })
})

/** The rail's nav is the only nav inside the aside; the drawer's nav is named "Menu". */
async function sidebar(): Promise<HTMLElement> {
  await waitFor(() => expect(document.querySelector('aside nav a')).not.toBeNull(), { timeout: 5000 })
  return document.querySelector<HTMLElement>('aside nav')!
}

describe('sidebar shell', () => {
  it('has no Home row and starts with Approvals, marked with the design flag icon', async () => {
    mount()
    const nav = await sidebar()
    expect(within(nav).queryByRole('link', { name: 'Home' })).toBeNull()
    const first = nav.querySelector('a')!
    expect(first.getAttribute('aria-label')).toBe('Approvals')
    expect(first.querySelector('svg')?.getAttribute('width')).toBe('18')
    expect(first.querySelector('path')?.getAttribute('d')).toBe(designIconPaths.flag)
    expect(within(screen.getByRole('navigation', { name: 'Menu' })).queryByRole('link', { name: 'Home' })).toBeNull()
  })

  it('the drawer lists Approvals first with the design flag icon', async () => {
    mount()
    const menu = await screen.findByRole('navigation', { name: 'Menu' }, { timeout: 5000 })
    const first = within(menu).getAllByRole('link')[0]!
    expect(first.textContent).toBe('Approvals')
    expect(first.querySelector('svg')?.getAttribute('width')).toBe('18')
    expect(first.querySelector('path')?.getAttribute('d')).toBe(designIconPaths.flag)
  })

  it('shows the Assistant word only when the sidebar is expanded', async () => {
    mount()
    await sidebar()
    expect(screen.getByText('assistant')).toBeTruthy()
    cleanup()
    useUIStore.setState({ sidebarCollapsed: true })
    mount()
    expect(await sidebar()).toBeTruthy()
    expect(screen.queryByText('assistant')).toBeNull()
  })

  it('a page with its own doctype icon shows it, others keep the module icon', async () => {
    mount()
    const nav = await sidebar()
    expect(within(nav).getByRole('link', { name: 'Customer' }).querySelector('.lucide-truck')).not.toBeNull()
    expect(within(nav).getByRole('link', { name: 'Invoice' }).querySelector('.lucide-truck')).toBeNull()
  })

  it('the group header chevron sits on the right and turns when the group closes', async () => {
    mount()
    const nav = await sidebar()
    const header = within(nav).getByRole('button', { name: 'Sales' })
    const chevron = () => header.querySelector('svg')!
    expect(header.lastElementChild).toBe(chevron())
    expect(chevron().getAttribute('class')).toContain('rotate-0')
    fireEvent.click(header)
    expect(chevron().getAttribute('class')).toContain('-rotate-90')
  })

  it('the drawer switcher fills the row and its chevron follows the name', async () => {
    mount()
    await screen.findByRole('navigation', { name: 'Menu' }, { timeout: 5000 })
    const switcher = document.querySelector<HTMLElement>('button[aria-haspopup="menu"]')!
    const [name, chevron] = Array.from(switcher.children)
    expect(switcher.className.split(' ')).toContain('flex-1')
    expect(name!.className.split(' ')).not.toContain('flex-1')
    expect(chevron!.tagName.toLowerCase()).toBe('svg')
  })

  it('collapsed rail keeps the Approvals icon and no word', async () => {
    useUIStore.setState({ sidebarCollapsed: true })
    mount()
    const nav = await sidebar()
    expect(within(nav).getByRole('link', { name: 'Approvals' }).querySelector('path')?.getAttribute('d')).toBe(designIconPaths.flag)
  })

  it('names the page navigation and shows the rail tooltip on keyboard focus', async () => {
    useUIStore.setState({ sidebarCollapsed: true })
    mount()
    const nav = await sidebar()
    expect(nav.getAttribute('aria-label')).toBe('Pages')
    const customer = within(nav).getByRole('link', { name: 'Customer' })
    act(() => {
      customer.dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab', bubbles: true }))
      customer.focus()
    })
    expect(screen.getByRole('tooltip').textContent).toBe('Customer')
  })
})
