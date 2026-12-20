// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { createMemoryHistory, createRootRoute, createRoute, createRouter, Outlet, RouterProvider } from '@tanstack/react-router'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { ModuleGroup, NavigationConfig } from '@/types/api'
import { useUIStore } from '@/lib/ui-store'
import { MobileBottomBar } from './MobileBottomBar'
import { OPEN_WORKSPACE_NAVIGATOR_EVENT } from './module-navigation'
import { fetchRequests } from '@/lib/api/requests'
import { designIconPaths } from '@/components/ui/design-icons'

vi.mock('@/lib/api/requests', () => ({ fetchRequests: vi.fn(async () => ({ items: [], next_cursor: null })) }))

const modules: ModuleGroup[] = [{ module: 'Sales', label: 'Sales', doctypes: [{ name: 'Sale', resource_name: 'sale', label: 'Sale', is_child: false }] }]

function renderBar(path: string, remembered: string | null = null, inbox = true) {
  useUIStore.setState({ lastRecordDoctype: remembered, sidebarOpen: false })
  const navigation = { supported_capabilities: inbox ? ['requests.inbox.v2'] : [] } as unknown as NavigationConfig
  const root = createRootRoute({ component: () => <><MobileBottomBar navigation={navigation} modules={modules} visible /><Outlet /></> })
  const workspace = createRoute({ getParentRoute: () => root, path: '/workspace', component: () => <Outlet /> })
  const home = createRoute({ getParentRoute: () => workspace, path: '/', component: () => null })
  const requests = createRoute({ getParentRoute: () => workspace, path: 'requests', component: () => null })
  const doctype = createRoute({ getParentRoute: () => workspace, path: '$doctype', component: () => <Outlet /> })
  const list = createRoute({ getParentRoute: () => doctype, path: '/', component: () => null })
  const created = createRoute({ getParentRoute: () => doctype, path: 'new', component: () => null })
  const edit = createRoute({ getParentRoute: () => doctype, path: '$name', component: () => null })
  const routeTree = root.addChildren([workspace.addChildren([home, requests, doctype.addChildren([list, created, edit])])])
  const router = createRouter({ routeTree, history: createMemoryHistory({ initialEntries: [path] }) })
  render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><RouterProvider router={router} /></QueryClientProvider>)
  return screen.findByRole('navigation', { name: 'Main' })
}

afterEach(() => {
  cleanup()
  useUIStore.setState({ lastRecordDoctype: null, sidebarOpen: false })
})

describe('phone bottom bar breakpoint', () => {
  it('is hidden from the 761px desktop breakpoint up and shown at 760px and under', async () => {
    const nav = await renderBar('/workspace')
    // Whole-token match: a glued class such as `md:hiddenphone:hidden` must fail.
    expect(nav.className.split(/\s+/)).toContain('@min-[761px]/app:hidden')
    expect(nav.className.split(/\s+/)).not.toContain('md:hidden')
  })
})

describe('phone bottom bar slots', () => {
  it.each([
    ['a record list', '/workspace/sale', null, { slot: 'Sale', slotHref: '/workspace/sale', slotCurrent: true, newHref: '/workspace/sale/new' }],
    ['a record edit page', '/workspace/sale/SO-1', null, { slot: 'Sale', slotHref: '/workspace/sale', slotCurrent: true, newHref: '/workspace/sale/new' }],
    ['home with a remembered record type', '/workspace', 'sale', { slot: 'Sale', slotHref: '/workspace/sale', slotCurrent: false, newHref: '/workspace/sale/new' }],
    ['requests with a remembered record type', '/workspace/requests', 'sale', { slot: 'Sale', slotHref: '/workspace/sale', slotCurrent: false, newHref: '/workspace/sale/new' }],
    ['home with nothing known', '/workspace', null, { slot: 'Home', slotHref: '/workspace', slotCurrent: true, newHref: null }],
  ])('on %s the first slot and New follow the record type', async (_name, path, remembered, expected) => {
    const nav = await renderBar(path, remembered)
    const slot = within(nav).getByRole('link', { name: expected.slot })
    expect(slot.getAttribute('href')).toBe(expected.slotHref)
    expect(slot.getAttribute('aria-current') === 'page').toBe(expected.slotCurrent)
    if (expected.newHref) {
      expect(within(nav).getByRole('link', { name: 'New Sale' }).getAttribute('href')).toBe(expected.newHref)
    } else {
      const newButton = within(nav).getByRole('button', { name: 'New record' })
      expect((newButton as HTMLButtonElement).disabled).toBe(true)
      expect(newButton.getAttribute('aria-disabled')).toBe('true')
    }
  })

  it('remembers the record type of the current record page', async () => {
    await renderBar('/workspace/sale')
    expect(useUIStore.getState().lastRecordDoctype).toBe('sale')
  })

  it.each([
    ['with the requests inbox', true, 5],
    ['without the requests inbox', false, 4],
  ])('%s: %i slots in one flex row', async (_name, inbox, columns) => {
    const nav = await renderBar('/workspace', null, inbox)
    expect(nav.children).toHaveLength(columns)
    expect(nav.className.split(/\s+/)).toContain('justify-around')
    expect(nav.className.split(/\s+/)).not.toContain('grid')
    expect(within(nav).queryByRole('link', { name: 'Approvals' }) !== null).toBe(inbox)
  })

  it('draws New as a 56px rounded tile', async () => {
    const nav = await renderBar('/workspace/sale')
    const tile = within(nav).getByRole('link', { name: 'New Sale' }).firstElementChild as HTMLElement
    expect(tile.className.split(/\s+/)).toEqual(expect.arrayContaining(['rounded-[14px]', 'flex-[0_0_56px]', 'bg-ws-action']))
  })

  it('links Approvals to the requests page', async () => {
    const nav = await renderBar('/workspace')
    expect(within(nav).getByRole('link', { name: 'Approvals' }).getAttribute('href')).toBe('/workspace/requests')
  })

  it('opens the workspace navigator from Search', async () => {
    const nav = await renderBar('/workspace')
    let opened = 0
    const onOpen = () => { opened += 1 }
    window.addEventListener(OPEN_WORKSPACE_NAVIGATOR_EVENT, onOpen)
    fireEvent.click(within(nav).getByRole('button', { name: 'Search' }))
    window.removeEventListener(OPEN_WORKSPACE_NAVIGATOR_EVENT, onOpen)
    expect(opened).toBe(1)
  })

  it('opens the navigation sheet from Menu and reports it expanded', async () => {
    const nav = await renderBar('/workspace')
    const menu = within(nav).getByRole('button', { name: 'Menu' })
    expect(menu.getAttribute('aria-expanded')).toBe('false')
    fireEvent.click(menu)
    expect(useUIStore.getState().sidebarOpen).toBe(true)
    expect(within(nav).getByRole('button', { name: 'Menu' }).getAttribute('aria-expanded')).toBe('true')
  })

  it('has no Ask Kori control and no configured shortcut slots', async () => {
    const nav = await renderBar('/workspace/sale')
    expect(within(nav).queryByRole('button', { name: 'Ask Kori' })).toBeNull()
    expect(Array.from(nav.children).map((el) => el.textContent?.trim())).toEqual(['Sale', 'Search', '', 'Approvals', 'Menu'])
  })
})

describe('phone bottom bar icons', () => {
  it('draws Approvals with the flag icon', async () => {
    const nav = await renderBar('/workspace')
    const svg = within(nav).getByRole('link', { name: 'Approvals' }).querySelector('svg')
    expect(svg?.getAttribute('width')).toBe('22')
    expect(svg?.querySelector('path')?.getAttribute('d')).toBe(designIconPaths.flag)
  })

  it.each([
    ['the record list', '/workspace/sale', null, true],
    ['a record edit page', '/workspace/sale/SO-1', null, false],
    ['home with a remembered record type', '/workspace', 'sale', false],
  ])('shows the table icon on %s only as the record list', async (_name, path, remembered, table) => {
    const nav = await renderBar(path, remembered)
    const slot = within(nav).getByRole('link', { name: 'Sale' })
    expect(slot.querySelector('svg')?.getAttribute('class')?.split(/\s+/).includes('lucide-table')).toBe(table)
  })

  it('marks Approvals with a count while requests are pending', async () => {
    vi.mocked(fetchRequests).mockResolvedValueOnce({ items: [{}], next_cursor: null } as never)
    const nav = await renderBar('/workspace')
    const approvals = within(nav).getByRole('link', { name: 'Approvals' })
    await waitFor(() => expect(approvals.querySelector('span.bg-ws-amber-tint')?.textContent).toBe('1'))
  })
})
