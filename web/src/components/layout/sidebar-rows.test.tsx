// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { createMemoryHistory, createRootRoute, createRouter, RouterProvider } from '@tanstack/react-router'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { ModuleGroup, NavigationConfig } from '@/types/api'
import type { PageManifestListEntry } from '@/lib/api/page-manifests'
import { navigationQueryKey } from '@/lib/api/system'
import { useUIStore } from '@/lib/ui-store'
import { Sidebar } from './Sidebar'

vi.mock('@/lib/api/requests', async (original) => ({ ...await original<typeof import('@/lib/api/requests')>(), fetchRequests: vi.fn().mockResolvedValue({ items: [], next_cursor: null }) }))

const sales = {
  module: 'Sales', label: 'Sales',
  doctypes: [
    { name: 'Customer', resource_name: 'Customer', label: 'Customer', is_child: false },
    { name: 'Invoice', resource_name: 'Invoice', label: 'Invoice', is_child: false },
  ],
} as unknown as ModuleGroup
const stock = { module: 'Stock', label: 'Stock', doctypes: [{ name: 'Item', resource_name: 'Item', label: 'Item', is_child: false }] } as unknown as ModuleGroup

// A view screen: `till` belongs to Sales, `floor` to a module with no group.
const screenOf = (name: string, module: string): PageManifestListEntry => ({ name, route: `/${name}`, layout: 'workflow', label: name[0]!.toUpperCase() + name.slice(1), module, status: 'active', purpose: 'workflow' })
const till = screenOf('till', 'Sales')
const floor = screenOf('floor', 'Nowhere')

function mount(screens: PageManifestListEntry[] = [till, floor], path = '/workspace/Customer', modules = [sales, stock]) {
  const navigation = {
    modules, views: [], branding: { app_name: 'Shop', primary_color: '#000' },
    user: { name: 'u', full_name: 'U', email: 'u@x', roles: [] }, admin_capabilities: ['settings'],
    supported_capabilities: ['requests.inbox.v2'],
  } as unknown as NavigationConfig
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: Infinity } } })
  client.setQueryData(navigationQueryKey(), navigation)
  client.setQueryData(['page-manifests'], screens)
  const router = createRouter({
    routeTree: createRootRoute({ component: () => <Sidebar modulesOverride={modules} /> }),
    history: createMemoryHistory({ initialEntries: [path] }),
  })
  render(<QueryClientProvider client={client}><RouterProvider router={router} /></QueryClientProvider>)
}

async function sidebar(): Promise<HTMLElement> {
  await waitFor(() => expect(document.querySelector('aside nav a')).not.toBeNull(), { timeout: 5000 })
  return document.querySelector<HTMLElement>('aside nav')!
}

const tokens = (el: Element) => el.getAttribute('class')?.split(/\s+/) ?? []

afterEach(() => {
  cleanup()
  useUIStore.setState({ sidebarCollapsed: false })
})

describe('collapse button', () => {
  it.each([
    { collapsed: false, label: 'Collapse sidebar' },
    { collapsed: true, label: 'Expand sidebar' },
  ])('is a plain button with one 18px panel icon ($label)', async ({ collapsed, label }) => {
    useUIStore.setState({ sidebarCollapsed: collapsed })
    mount()
    await sidebar()
    const button = screen.getByRole('button', { name: label })
    expect(button.tagName).toBe('BUTTON')
    expect(button.getAttribute('type')).toBe('button')
    expect(button.getAttribute('title')).toContain(label.startsWith('Expand') ? 'Expand sidebar' : 'Collapse sidebar')
    for (const token of ['grid', 'size-8', 'border-0', 'bg-transparent', 'text-ws-ink-3', 'hover:bg-ws-paper/60', 'touch:size-12']) expect(tokens(button)).toContain(token)
    expect(tokens(button)).not.toContain('ghost')
    expect(button.querySelector('svg')?.getAttribute('class')).toContain('h-[18px] w-[18px]')
    expect(button.querySelector('.lucide-panel-left')).not.toBeNull()
  })

  it('toggles the sidebar when pressed', async () => {
    mount()
    await sidebar()
    fireEvent.click(screen.getByRole('button', { name: 'Collapse sidebar' }))
    expect(useUIStore.getState().sidebarCollapsed).toBe(true)
  })
})

describe('header and nav', () => {
  it('has no rule between the header and the nav', async () => {
    mount()
    await sidebar()
    const aside = document.querySelector('aside')!
    expect(aside.firstElementChild?.nextElementSibling?.tagName).toBe('NAV')
  })
})

describe('row colour', () => {
  it('a row that is not current has an ink label and an ink-3 icon', async () => {
    mount()
    const nav = await sidebar()
    const row = within(nav).getByRole('link', { name: 'Till' })
    expect(row.getAttribute('aria-current')).toBeNull()
    expect(tokens(row)).toContain('text-ws-ink')
    expect(tokens(row)).not.toContain('text-ws-ink-2')
    expect(tokens(row)).toContain('[&_svg]:text-ws-ink-3')
  })

  it('the current row keeps the ink label and takes the ink icon', async () => {
    mount([till, floor], '/workspace/till')
    const nav = await sidebar()
    const row = within(nav).getByRole('link', { name: 'Till' })
    expect(row.getAttribute('aria-current')).toBe('page')
    expect(tokens(row)).toEqual(expect.arrayContaining(['text-ws-ink', 'bg-ws-paper', 'font-bold', '[&_svg]:text-ws-ink']))
  })

  it('the Add modules row label is ink, not ink-2', async () => {
    mount()
    await sidebar()
    const add = screen.getByRole('link', { name: 'Add modules' })
    expect(tokens(add)).toContain('text-ws-ink')
    expect(tokens(add)).not.toContain('text-ws-ink-2')
  })
})

describe('view screens', () => {
  it('have no Work heading', async () => {
    mount()
    const nav = await sidebar()
    expect(within(nav).queryByText('Work')).toBeNull()
  })

  it('sit after their module record pages, and a screen with no group comes first, above every group', async () => {
    mount()
    const nav = await sidebar()
    const labels = Array.from(nav.querySelectorAll('a[aria-label]')).map((a) => a.getAttribute('aria-label'))
    expect(labels).toEqual(['Approvals', 'Floor', 'Customer', 'Invoice', 'Till', 'Item'])
  })

  it('a register named like a record type is the one row for it', async () => {
    const register = { ...screenOf('customer', 'Sales'), layout: 'register' } as PageManifestListEntry
    mount([register], '/workspace/Invoice')
    const nav = await sidebar()
    expect(within(nav).getAllByRole('link', { name: 'Customer' })).toHaveLength(1)
    expect(within(nav).getByRole('link', { name: 'Invoice' })).toBeTruthy()
  })

  it('a screen whose module has no group is listed before the first group header', async () => {
    mount()
    const nav = await sidebar()
    const floorRow = within(nav).getByRole('link', { name: 'Floor' })
    const firstHeader = within(nav).getByRole('button', { name: 'Sales' })
    expect(floorRow.compareDocumentPosition(firstHeader) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  })

  it('a screen row uses the MonitorPlay icon', async () => {
    mount()
    const nav = await sidebar()
    expect(within(nav).getByRole('link', { name: 'Till' }).querySelector('.lucide-monitor-play')).not.toBeNull()
  })
})
