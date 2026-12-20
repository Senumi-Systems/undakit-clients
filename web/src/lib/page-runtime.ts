import { useQuery, keepPreviousData } from '@tanstack/react-query'
import { fetchPageManifestByRoute } from './api/page-manifests'

export interface PageRuntimeRequest {
  route: string
  version?: string
  enabled?: boolean
}

export function usePageManifest({ route, version, enabled = true }: PageRuntimeRequest) {
  return useQuery({
    queryKey: ['page-manifest', route, version],
    queryFn: async () => fetchPageManifestByRoute(route, version),
    staleTime: 0,
    enabled,
    refetchOnMount: 'always',
    placeholderData: keepPreviousData,
  })
}
