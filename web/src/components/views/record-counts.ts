import { useQuery } from '@tanstack/react-query'
import { fetchList } from '@/lib/api/resources'
import { useUIStore } from '@/lib/ui-store'

interface RecordCountsOptions {
  doctype: string
  /** True while a filter, the search or a saved view narrows the list. */
  narrowed: boolean
  enabled: boolean
}

/**
 * Counts for a record list. `total` is every record of the DocType and `shown` is the open
 * list's own match count (its filters, search and saved view), so the header always agrees
 * with the rows. `shown` is undefined when nothing narrows the list.
 */
export function useRecordCounts({ doctype, narrowed, enabled }: RecordCountsOptions): { total?: number; shown?: number } {
  const listed = useUIStore((store) => store.listMatches[doctype])
  const everything = useQuery({
    queryKey: ['record-count', doctype],
    queryFn: () => fetchList(doctype, { limit: 1 }),
    enabled: enabled && narrowed,
    staleTime: 0,
    refetchOnMount: 'always',
  })
  if (!narrowed) return { total: listed }
  return { total: everything.data?.meta.total, shown: listed }
}
