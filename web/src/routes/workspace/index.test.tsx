// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, render, screen } from '@testing-library/react'
import { createMemoryHistory, createRootRoute, createRouter, RouterProvider } from '@tanstack/react-router'
import { navigationQueryKey } from '@/lib/api/system'
import { WorkspaceModulesContext } from '@/lib/workspace-modules-context'
import { navigationFor } from '@/components/layout/insights-fixtures'
import type { NavigationConfig } from '@/types/api'
import DashboardPage from './index'

afterEach(cleanup)

async function openHome(navigation: NavigationConfig) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  client.setQueryData(navigationQueryKey(), navigation)
  const router = createRouter({
    routeTree: createRootRoute({ component: () => <WorkspaceModulesContext.Provider value={navigation.modules}><DashboardPage /></WorkspaceModulesContext.Provider> }),
    history: createMemoryHistory({ initialEntries: ['/'] }),
  })
  render(<QueryClientProvider client={client}><RouterProvider router={router} /></QueryClientProvider>)
  await screen.findByText(/Welcome/)
}

describe('home for members who cannot build the workspace', () => {
  const blank = { has_configuration: false, modules: [] }

  it('says nothing about workspace setup to a cashier', async () => {
    await openHome(navigationFor([], blank))
    expect(screen.queryByText('No modules installed yet')).toBeNull()
    expect(screen.queryByText(/Ask an administrator/)).toBeNull()
  })

  it.each([
    ['a cashier', [] as string[], false],
    ['someone who can build', ['doctypes'], true],
  ])('tells %s a workspace with no modules has none yet, as a state and not an error', async (_who, capabilities, seesCard) => {
    await openHome(navigationFor(capabilities, blank))
    expect(screen.queryByRole('alert')).toBeNull()
    expect(screen.queryByText(/could not be loaded/)).toBeNull()
    expect(Boolean(screen.queryByText('No modules installed yet'))).toBe(seesCard)
    expect(screen.queryByText(/Ask an administrator/)).toBeNull()
  })

  it('offers no invented setup action when there is no setup to continue', async () => {
    await openHome(navigationFor(['doctypes'], blank))
    expect(screen.queryByRole('link', { name: /Continue setup/ })).toBeNull()
  })
})

describe('Sell entry on home', () => {
  it('links the module register as the first action for an actor who has one', async () => {
    await openHome(navigationFor([]))
    const sell = await screen.findByRole('link', { name: 'Sell' })
    expect(sell.getAttribute('href')).toBe('/workspace/sell')
    expect(sell.closest('section')?.querySelector('a')).toBe(sell)
  })

  it('offers none when the actor has no register view', async () => {
    await openHome(navigationFor([], { views: [] }))
    expect(screen.queryByRole('link', { name: 'Sell' })).toBeNull()
  })
})
