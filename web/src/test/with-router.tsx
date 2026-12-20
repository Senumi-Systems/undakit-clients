import type { ReactNode } from 'react'
import { createMemoryHistory, createRootRoute, createRoute, createRouter, RouterProvider } from '@tanstack/react-router'

/** Mounts node under a memory router with a /workspace route, for components that use router Links. */
export function withRouter(node: ReactNode) {
  const root = createRootRoute({ component: () => <>{node}</> })
  const workspace = createRoute({ getParentRoute: () => root, path: '/workspace', component: () => null })
  const router = createRouter({ routeTree: root.addChildren([workspace]), history: createMemoryHistory({ initialEntries: ['/'] }) })
  return <RouterProvider router={router} />
}
