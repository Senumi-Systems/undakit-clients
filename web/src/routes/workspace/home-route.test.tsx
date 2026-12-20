// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, render, screen } from '@testing-library/react'
import { createMemoryHistory, createRootRoute, createRoute, createRouter, RouterProvider } from '@tanstack/react-router'
import { navigationQueryKey } from '@/lib/api/system'
import { WorkspaceHomeRoute, WorkspaceOnboardingRoute } from './home-route'
import type { NavigationConfig } from '@/types/api'

vi.mock('@/routes/workspace/index', () => ({ default: () => <p>Workspace home</p> }))

const nav = (over: Partial<NavigationConfig>): NavigationConfig => ({
  modules: [], views: [], has_configuration: false, branding: { app_name: 'Shop', primary_color: '#000' },
  user: { name: 'u', full_name: 'U', email: 'u@x', roles: [] }, admin_capabilities: [], ...over,
})
const owner = ['doctypes', 'permissions', 'users']
const configured = { has_configuration: true, modules: [{ module: 'POS', label: 'POS', doctypes: [] }] }

async function open(path: string, navigation: NavigationConfig) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  client.setQueryData(navigationQueryKey(), navigation)
  const root = createRootRoute()
  const tree = root.addChildren([
    createRoute({ getParentRoute: () => root, path: '/workspace', component: WorkspaceHomeRoute }),
    createRoute({ getParentRoute: () => root, path: '/workspace/onboarding', component: WorkspaceOnboardingRoute }),
  ])
  const router = createRouter({ routeTree: tree, history: createMemoryHistory({ initialEntries: [path] }) })
  render(<QueryClientProvider client={client}><RouterProvider router={router} /></QueryClientProvider>)
  await screen.findByText(/Workspace home/)
  return router
}

afterEach(cleanup)

describe('workspace home', () => {
  it('shows the normal home page to an administrator of a blank workspace', async () => {
    await open('/workspace', nav({ admin_capabilities: owner }))
    expect(screen.getByText('Workspace home')).toBeTruthy()
  })

  it('shows the home page to an administrator once the workspace has modules', async () => {
    await open('/workspace', nav({ ...configured, admin_capabilities: owner }))
    expect(screen.getByText('Workspace home')).toBeTruthy()
  })

  it('shows the home page to a member without admin capabilities in a blank workspace', async () => {
    await open('/workspace', nav({ user: { name: 'c', full_name: 'C', email: 'c@x', roles: ['Cashier'] } }))
    expect(screen.getByText('Workspace home')).toBeTruthy()
  })
})

describe('retired onboarding route', () => {
  it('sends old /workspace/onboarding links to the workspace home, whoever opens them', async () => {
    const router = await open('/workspace/onboarding', nav({ ...configured, admin_capabilities: owner }))
    expect(router.state.location.pathname).toBe('/workspace')
    cleanup()
    const member = await open('/workspace/onboarding', nav({ ...configured, user: { name: 'c', full_name: 'C', email: 'c@x', roles: ['Cashier'] } }))
    expect(member.state.location.pathname).toBe('/workspace')
  })
})
