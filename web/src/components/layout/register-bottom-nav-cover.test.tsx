// @vitest-environment jsdom
import { cleanup, render, screen, within } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { createMemoryHistory, createRootRoute, createRouter, Outlet, RouterProvider } from '@tanstack/react-router'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { NavigationConfig } from '@/types/api'
import { navigationQueryKey } from '@/lib/api/system'
import { RegisterLayoutView } from '@/manifest/runtime/RegisterLayout'
import { MobileBottomBar } from './MobileBottomBar'

const doctype = (name: string) => ({ name, resource_name: name.toLowerCase(), label: name, is_child: false })
const navigation = {
  modules: [{ module: 'POS', label: 'POS', doctypes: ['Register', 'Sale'].map(doctype) }],
  views: [{ name: 'Sell', label: 'Sell', route: '/sell', type: 'register', module: 'POS' }],
  branding: { app_name: 'Shop', primary_color: '#000' }, user: { name: 'u', full_name: 'U', email: 'u@x', roles: [] }, admin_capabilities: [],
} as unknown as NavigationConfig

const register = (sheetOpen: boolean) => (
  <RegisterLayoutView main={<p>Catalogue</p>} side={<p>Lines</p>} count={0} totalLabel="KES 0.00" sheetOpen={sheetOpen} onSheetOpenChange={vi.fn()} onCharge={vi.fn()} />
)

function mount(withRegister: false | 'bar' | 'sheet') {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  client.setQueryData(navigationQueryKey(), navigation)
  const ui = () => (
    <>
      <MobileBottomBar navigation={{ ...navigation, supported_capabilities: ['requests.inbox.v2'] } as NavigationConfig} modules={navigation.modules} visible />
      {withRegister && register(withRegister === 'sheet')}
      <Outlet />
    </>
  )
  const router = createRouter({ routeTree: createRootRoute({ component: ui }), history: createMemoryHistory({ initialEntries: ['/'] }) })
  return { client, view: <QueryClientProvider client={client}><RouterProvider router={router} /></QueryClientProvider> }
}

afterEach(cleanup)

describe('phone bottom navigation under the register cart bar', () => {
  it.each([
    ['the sticky cart bar is shown', 'bar' as const, 0],
    ['the cart sheet is open', 'sheet' as const, 0],
    ['no register is mounted (closed-till screen, other pages)', false as const, 4],
  ])('leaves no tab stop on the covered navigation when %s', async (_name, state, stops) => {
    const { view } = mount(state)
    render(view)
    await screen.findByText(state ? 'Catalogue' : 'Home')
    const nav = screen.queryByRole('navigation', { name: 'Main', hidden: true })
    const tabbable = nav ? [...within(nav).queryAllByRole('link'), ...within(nav).queryAllByRole('button')].filter((el) => !(el as HTMLButtonElement).disabled).length : 0
    expect(tabbable).toBe(stops)
    if (stops === 0) expect(screen.queryByRole('button', { name: 'Ask Kori', hidden: true })).toBeNull()
  })
})
