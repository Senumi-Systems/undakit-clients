import { useMemo } from 'react'
import { useQuery } from '@tanstack/react-query'
import { api } from '@/lib/api/client'
import { useBusinessCatalog } from './business-catalog-context'
import { findTillOperations } from './till-operations'
import { useTillSession } from './till-session'

type Row = Record<string, unknown>

/** The shift's Paid sales: how many, and their total. Summed over owners' rows of the x_report query. */
export interface ShiftTotals {
  sales: number
  total: number
}

/**
 * The open shift's Paid totals from the published x_report query. `ready` is false when the Engine publishes no such
 * query. `load` re-reads them for the X report and resolves null when the read fails.
 */
export function useShiftTotals(): { totals: ShiftTotals | undefined; ready: boolean; load: () => Promise<ShiftTotals | null> } {
  const catalog = useBusinessCatalog()
  const session = useTillSession()
  const query = useMemo(() => (catalog && session ? findTillOperations(catalog, session.ownerModuleId).shiftSummary : undefined), [catalog, session])
  const scoped = useMemo(() => (catalog ? api.forBusinessScope(catalog.business_scope) : null), [catalog])
  const till = session?.till ?? ''
  const { data, refetch } = useQuery({
    queryKey: ['till-shift-totals', till],
    enabled: !!scoped && !!query && !!till,
    queryFn: async (): Promise<ShiftTotals> => {
      const result = await scoped!.executePublishedQuery(query!, { till_session: till }, undefined, query!.page_limit)
      const rows = Array.isArray(result.data) ? result.data as Row[] : []
      const paid = rows.filter((row) => row.status === 'Paid')
      return {
        sales: paid.reduce((sum, row) => sum + (Number(row.sale_count) || 0), 0),
        total: paid.reduce((sum, row) => sum + (Number(row.total) || 0), 0),
      }
    },
  })
  const load = async () => {
    const result = await refetch()
    return result.isError || !result.data ? null : result.data
  }
  return { totals: data, ready: !!query && !!till, load }
}
