import type { QueryClient } from '@tanstack/react-query'

export function removeStaleWorkspaceQueries(client: QueryClient, tenantPrefix: string): void {
  client.removeQueries({
    // A tenant/actor change and a newly enabled page query can be observed in
    // the same render. Removing an active query here destroys its in-flight
    // fetch and leaves that page pending until an explicit refetch. Keep the
    // current rendered projection; inactive projections are safe to evict.
    predicate: (query) => !query.isActive() && !(query.queryKey[0] === 'navigation' && query.queryKey[1] === tenantPrefix),
  })
}
