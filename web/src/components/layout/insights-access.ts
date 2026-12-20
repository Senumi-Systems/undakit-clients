import { useQuery } from '@tanstack/react-query'
import { UndakitApiError } from '@/lib/api/client'
import { fetchNavigation, navigationQueryKey } from '@/lib/api/system'
import { fetchDashboards } from '@/lib/api/insights'
import { fetchExploreCatalog } from '@/lib/api/explore'

export interface InsightsAccess {
  /** The Explore catalog lists at least one record type the actor can read. Gates the Insights entry and Explore. */
  explore: boolean
  /** The actor can read at least one dashboard. Gates the Insights page. */
  dashboards: boolean
}

/**
 * Whether the caller's role has Insights (navigation.insights). Older Engines do not send the flag, so it means allowed.
 * Until the navigation answer arrives nothing is allowed, so no Insights call goes out before the flag is known.
 * Shares the navigation query the sidebar reads.
 */
export function useInsightsAllowed(): boolean {
  const navigation = useQuery({ queryKey: navigationQueryKey(), queryFn: fetchNavigation, staleTime: 60_000 })
  if (!navigation.data) return false
  return navigation.data.insights !== false
}

const NO_INSIGHTS: InsightsAccess = { explore: false, dashboards: false }

/** What the Insights section may offer. A role without Insights asks nothing and is offered nothing. */
export function useInsightsAccess(): InsightsAccess {
  const allowed = useInsightsAllowed()
  const explore = useQuery({ queryKey: ['explore', 'catalog'], queryFn: ({ signal }) => fetchExploreCatalog(signal), staleTime: 60_000, retry: false, enabled: allowed })
  const dashboards = useQuery({ queryKey: ['insights', 'dashboards'], queryFn: fetchDashboards, staleTime: 60_000, retry: false, enabled: allowed })
  if (!allowed) return NO_INSIGHTS

  const exploreDenied = explore.error instanceof UndakitApiError && explore.error.status === 403
  return {
    explore: !exploreDenied && (explore.data ? explore.data.length > 0 : explore.isError),
    dashboards: (dashboards.data?.length ?? 0) > 0,
  }
}
