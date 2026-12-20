import { useQuery } from '@tanstack/react-query'
import { CATALOGUE_REFRESH_MS, defaultCatalogueStore, syncCatalogue, type CatalogueRow, type CatalogueSource, type CatalogueStore } from './till-catalogue'

export interface TillCatalogue {
  items: CatalogueRow[]
  /** Epoch milliseconds of the copy on screen, or null when nothing is stored yet. */
  updatedAt: number | null
  refreshing: boolean
}

const EMPTY: TillCatalogue = { items: [], updatedAt: null, refreshing: false }

/**
 * Serves the stored catalogue at once and refreshes it in the background on mount and every
 * CATALOGUE_REFRESH_MS. A failed refresh (offline, server error) keeps the stored copy; nothing waits on it.
 */
export function useTillCatalogue(source: CatalogueSource | null, store: CatalogueStore = defaultCatalogueStore()): TillCatalogue {
  const key = source?.key ?? ''
  const stored = useQuery({
    queryKey: ['till-catalogue', 'stored', key],
    queryFn: async () => (await store.get(key)) ?? null,
    enabled: Boolean(source),
    staleTime: Infinity,
  })
  const refresh = useQuery({
    queryKey: ['till-catalogue', 'refresh', key],
    queryFn: () => {
      if (!source) throw new Error('No catalogue source')
      return syncCatalogue(source, store)
    },
    enabled: Boolean(source),
    staleTime: 0,
    refetchOnMount: 'always',
    refetchInterval: CATALOGUE_REFRESH_MS,
    retry: false,
  })
  if (!source) return EMPTY
  const current = refresh.data ?? stored.data ?? null
  return {
    items: current?.items ?? [],
    updatedAt: current?.updatedAt ?? null,
    refreshing: refresh.isFetching,
  }
}
