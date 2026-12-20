import { useInfiniteQuery } from '@tanstack/react-query'
import { useNavigate } from '@tanstack/react-router'
import { Alert } from '@/components/ui/alert'
import { fullValue, type ValueUnit } from '@/components/ui/bar-chart-model'
import { Button } from '@/components/ui/button'
import { CardDescription } from '@/components/ui/card'
import { Drawer } from '@/components/ui/drawer'
import { EmptyState } from '@/components/ui/empty-state'
import { LoadMore } from '@/components/ui/load-more'
import { Skeleton } from '@/components/ui/skeleton'
import { Cluster, Inline, Stack } from '@/components/ui/stack'
import { drillMetric, type MetricDrillRecord, type MetricDrillRequest, type MetricDrillResult } from '@/lib/api/insights'
import { useSiteSettings } from '@/lib/site-settings'
import { useUIStore } from '@/lib/ui-store'
import { DRILL_UNAVAILABLE, listFiltersOf, PANEL_WIDTH, plainEngineError, recordLine, recordWhen, timeIsDateOnly, type DrillTarget } from './drill-model'

/** Amounts in the panel are whole units with the currency, as the design shows them (KES 38,450), as Explore rows do. */
const WHOLE_UNITS = 0

/** The records behind one number: the total they add up to, then the records newest first, read a page at a time as the person scrolls. */
export function DrillPanel({ target, onClose }: Readonly<{ target: DrillTarget; onClose: () => void }>) {
  const navigate = useNavigate()
  const setFilterState = useUIStore((store) => store.setFilterState)
  const settings = useSiteSettings()
  const money = { currency: settings.data?.currency ?? '', precision: WHOLE_UNITS, unit: target.unit }
  const drill = useDrillPages(target.request)
  const first = drill.data?.pages[0]
  const listRule = first ? listFiltersOf(first.filters) : undefined
  const openList = () => {
    if (!first || !listRule) return
    setFilterState(first.doctype, listRule.state)
    void navigate({ to: '/workspace/$doctype', params: { doctype: first.doctype } })
  }
  return (
    <Drawer
      open
      onClose={onClose}
      kind="dialog"
      title={target.heading}
      width={PANEL_WIDTH}
      bottomOnPhone
      footer={first && listRule?.exact && first.list_openable ? <Button type="button" block className="h-12" onClick={openList}>{`Open in ${first.doctype} with this filter`}</Button> : undefined}
    >
      <Stack className="gap-3 px-5 py-3">
        {first && <CardDescription className="text-[13px]">{`${target.rangeText} · ${fullValue(Number(first.total), money.currency, money.precision, money.unit)} · newest first`}</CardDescription>}
        <RecordPages drill={drill} money={money} when={(occurredAt) => recordWhen(occurredAt, target.timeZone, timeIsDateOnly(first?.filters ?? []))} />
      </Stack>
    </Drawer>
  )
}

// The records, read a page at a time: the cursor of each page is the next_cursor of the one before.
function useDrillPages(request: MetricDrillRequest) {
  return useInfiniteQuery({
    queryKey: ['drill', request],
    queryFn: ({ pageParam, signal }) => drillMetric({ ...request, cursor: pageParam === '' ? undefined : pageParam }, signal),
    initialPageParam: '',
    getNextPageParam: (page: MetricDrillResult) => (page.next_cursor === '' || page.next_cursor === undefined ? undefined : page.next_cursor),
    retry: false,
  })
}

interface RecordPagesProps {
  drill: ReturnType<typeof useDrillPages>
  money: { currency: string; precision: number | null; unit: ValueUnit }
  /** A record's time as shown: in the shop's zone, or the day only for a Date. */
  when: (occurredAt: string) => string
}

// Loading, the error, the empty result, or the records with the next page read as the list scrolls to its end.
function RecordPages({ drill, money, when }: Readonly<RecordPagesProps>) {
  const rows = drill.data?.pages.flatMap((page) => page.rows) ?? []
  const { hasNextPage, isFetchingNextPage, fetchNextPage } = drill
  if (drill.isPending) return <SkeletonRows />
  if (drill.error) return <Alert tone="danger" summary={plainEngineError(drill.error, DRILL_UNAVAILABLE)} />
  if (rows.length === 0) return <EmptyState title="No records behind this number." framed={false} />
  return (
    <>
      <RecordList rows={rows} money={money} when={when} />
      <LoadMore loading={isFetchingNextPage} onVisible={() => { if (hasNextPage && !isFetchingNextPage) void fetchNextPage() }} />
    </>
  )
}

function SkeletonRows() {
  return (
    <Stack className="gap-2" role="status" aria-label="Loading the records">
      {Array.from({ length: 5 }, (_, index) => <Skeleton key={index} className="h-[52px] w-full" />)}
    </Stack>
  )
}

function RecordList({ rows, money, when }: Readonly<{ rows: readonly MetricDrillRecord[]; money: RecordPagesProps['money']; when: RecordPagesProps['when'] }>) {
  return (
    <Stack role="list" aria-label="Records" className="gap-0">
      {rows.map((row, index) => (
        <Cluster key={`${row.name}-${String(index)}`} role="listitem" className="min-h-[52px] justify-between gap-3 border-b border-ws-line-faint py-2">
          <Stack className="min-w-0 gap-0.5">
            <Inline className="truncate text-sm font-semibold text-ws-ink">{recordLine(row)}</Inline>
            <Inline className="text-xs text-ws-ink-3">{when(row.occurred_at)}</Inline>
          </Stack>
          <Inline className="shrink-0 text-sm font-semibold tabular-nums">{fullValue(Number(row.value), money.currency, money.precision, money.unit)}</Inline>
        </Cluster>
      ))}
    </Stack>
  )
}
