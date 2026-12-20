import { useQuery } from '@tanstack/react-query'
import { fetchCloudTenantId } from '@/lib/api/team'
import { getSitePrefix } from '@/lib/basepath'
import { loadRuntimeConfig } from '@/lib/runtime-config'

/** Resolves the Cloud tenant id from the Engine for the current workspace route. `tenant` is null until known or when it cannot be resolved (`error` set). */
export function useCloudTenantId() {
  const route = typeof window === 'undefined' ? '' : getSitePrefix() || window.location.host
  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['cloud-tenant-id', `${loadRuntimeConfig().apiBaseUrl}|${route}`],
    queryFn: ({ signal }) => fetchCloudTenantId(signal),
    staleTime: Infinity,
    retry: false,
  })
  return { tenant: data ?? null, isLoading, error, retry: () => void refetch() }
}
