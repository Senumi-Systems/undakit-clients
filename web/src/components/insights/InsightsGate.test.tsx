// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { createMemoryHistory, createRootRoute, createRouter, RouterProvider } from '@tanstack/react-router'
import { afterEach, describe, expect, it } from 'vitest'
import { navigationQueryKey } from '@/lib/api/system'
import { navigationFor } from '@/components/layout/insights-fixtures'
import { InsightsGate } from './InsightsGate'

afterEach(cleanup)

function renderGate(over: Parameters<typeof navigationFor>[1]) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  client.setQueryData(navigationQueryKey(), navigationFor([], over))
  const body = () => <QueryClientProvider client={client}><InsightsGate><p>Insights body</p></InsightsGate></QueryClientProvider>
  const router = createRouter({ routeTree: createRootRoute({ component: body }), history: createMemoryHistory({ initialEntries: ['/workspace/insights'] }) })
  render(<RouterProvider router={router} />)
}

describe('InsightsGate', () => {
  it.each([
    { name: 'a role with Insights sees the page', over: { insights: true }, shows: 'Insights body', hides: null },
    { name: 'an older Engine without the flag sees the page', over: {}, shows: 'Insights body', hides: null },
    { name: 'a role without Insights sees the plain state, not the page', over: { insights: false }, shows: 'Insights is not available for your role', hides: 'Insights body' },
  ])('$name', async ({ over, shows, hides }) => {
    renderGate(over)
    expect(await screen.findByText(shows)).toBeTruthy()
    if (hides !== null) expect(screen.queryByText(hides)).toBeNull()
  })
})
