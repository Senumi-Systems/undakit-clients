import { QueryClient } from '@tanstack/react-query'
import { hashTenantQueryKey } from './tenant-query-scope'
import { onRecordsWritten } from './record-writes'
import { onConfigVersionRaised } from './config-version'

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      queryKeyHashFn: hashTenantQueryKey,
      staleTime: 30_000,
      gcTime: 30 * 60_000,              // 30 minutes cache retention
      retry: 1,
      refetchOnWindowFocus: true,
      structuralSharing: true,          // Prevents object identity changes on refetch
    },
  },
})

// A saved record can change other records (a stock adjustment changes the
// product's stock), so after any write every cached record and the views built
// from them are marked stale and read again the next time they are shown.
function markRecordsStale(): void {
  void queryClient.invalidateQueries({ queryKey: ['resource'] })
  void queryClient.invalidateQueries({ queryKey: ['manifest-resource'] })
  void queryClient.invalidateQueries({ queryKey: ['view-data'] })
}

onRecordsWritten(markRecordsStale)

// Schemas stay fresh until the config changes; a reply with a newer config version marks them stale.
onConfigVersionRaised(() => void queryClient.invalidateQueries({ queryKey: ['doctype'] }))
