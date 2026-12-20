// @vitest-environment jsdom
import { cleanup, render, screen, within } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { createMemoryHistory, createRootRoute, createRouter, RouterProvider } from '@tanstack/react-router'
import { afterEach, describe, expect, it, beforeEach } from 'vitest'
import type { ModuleGroup, NavigationConfig } from '@/types/api'
import { navigationQueryKey } from '@/lib/api/system'
import { MenuDrawerPanel } from './MenuDrawer'
import { Sidebar } from './Sidebar'
import { useUIStore } from '@/lib/ui-store'

// The phone menu is a drawer; it renders only while the UI store has it open.
beforeEach(() => useUIStore.setState({ sidebarOpen: true }))

function customersModule(resourceName: string): ModuleGroup {
  return {
    module: 'Sales',
    label: 'Sales',
    doctypes: [{ name: 'Customer', resource_name: resourceName, label: 'Customer', is_child: false }],
  } as unknown as ModuleGroup
}

// `basepath` is what the router gets from a /s/:site URL (see getBasepath in router.tsx).
function mount(path: string, { basepath, resourceName = 'Customer' }: { basepath?: string; resourceName?: string } = {}) {
  const customers = customersModule(resourceName)
  const navigation = {
    modules: [customers], views: [], branding: { app_name: 'Shop', primary_color: '#000' },
    user: { name: 'u', full_name: 'U', email: 'u@x', roles: [] }, admin_capabilities: [],
  } as unknown as NavigationConfig
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: Infinity } } })
  client.setQueryData(navigationQueryKey(), navigation)
  client.setQueryData(['page-manifests'], [])
  const router = createRouter({
    basepath,
    routeTree: createRootRoute({
      component: () => (
        <>
          <Sidebar modulesOverride={[customers]} />
          <MenuDrawerPanel modulesOverride={[customers]} />
        </>
      ),
    }),
    history: createMemoryHistory({ initialEntries: [path] }),
  })
  render(<QueryClientProvider client={client}><RouterProvider router={router} /></QueryClientProvider>)
}

afterEach(() => cleanup())

// Both the sidebar and the menu drawer must mark exactly the current route's row, and no Home row exists.
describe('current row', () => {
  it('on a page the row is current in both navigations, and there is no Home row', async () => {
    mount('/workspace/Customer')
    const navs = await screen.findAllByRole('navigation', {}, { timeout: 5000 })
    expect(navs).toHaveLength(2)
    for (const nav of navs) {
      expect(within(nav).getByRole('link', { name: 'Customer' }).getAttribute('aria-current')).toBe('page')
      expect(within(nav).queryByRole('link', { name: 'Home' })).toBeNull()
    }
  })

  // The row route comes from resource_name, but a URL can arrive in another case or with the /s/:site prefix.
  it.each([
    { name: 'site-prefixed URL', path: '/s/acme/workspace/Customer', basepath: '/s/acme', resourceName: 'Customer', current: true },
    { name: 'site-prefixed URL, lower-case segment', path: '/s/acme/workspace/customer', basepath: '/s/acme', resourceName: 'Customer', current: true },
    { name: 'resource_name lower-case, URL Customer', path: '/workspace/Customer', resourceName: 'customer', current: true },
    { name: 'resource_name lower-case, site-prefixed URL', path: '/s/acme/workspace/Customer', basepath: '/s/acme', resourceName: 'customer', current: true },
    { name: 'a record under the doctype', path: '/s/acme/workspace/Customer/CUST-0001', basepath: '/s/acme', resourceName: 'customer', current: true },
    { name: 'another doctype', path: '/s/acme/workspace/Invoice', basepath: '/s/acme', resourceName: 'Customer', current: false },
  ])('$name marks the Customer row: $current', async ({ path, basepath, resourceName, current }) => {
    mount(path, { basepath, resourceName })
    const navs = await screen.findAllByRole('navigation', {}, { timeout: 5000 })
    for (const nav of navs) {
      const row = within(nav).getByRole('link', { name: 'Customer' })
      expect(row.getAttribute('aria-current') === 'page').toBe(current)
    }
  })
})
