import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { useParams } from '@tanstack/react-router'
import { format } from 'date-fns'
import { InsightsGate } from '@/components/insights/InsightsGate'
import { InsightsPage } from '@/components/insights/InsightsPage'
import { PageFrame } from '@/components/layout/PageFrame'
import { EmptyState } from '@/components/ui/empty-state'
import { Skeleton } from '@/components/ui/skeleton'
import { fetchDashboards } from '@/lib/api/insights'
import { readLastReport, writeLastReport } from '@/lib/insights-last-report'

// The dashboard name in the path, when the route has one.
function dashboardName(params: unknown): string | undefined {
  return typeof params === 'object' && params !== null && 'name' in params && typeof params.name === 'string' ? params.name : undefined
}

// The Insights page for the dashboard named in the path; without one, the report last opened on this device, else the first one the caller can read.
export default function InsightsRoute() {
  return <InsightsGate><InsightsLibrary /></InsightsGate>
}

function InsightsLibrary() {
  const name = dashboardName(useParams({ strict: false }))
  const [today] = useState(() => format(new Date(), 'yyyy-MM-dd'))
  const [lastOpened] = useState(readLastReport)
  const dashboards = useQuery({ queryKey: ['insights', 'dashboards'], queryFn: fetchDashboards, staleTime: 60_000, retry: false })
  const list = dashboards.data ?? []
  const selected = list.find((dashboard) => dashboard.name === name) ?? list.find((dashboard) => dashboard.name === lastOpened) ?? list.at(0)
  // Remembered as the page opens on a report; the write is idempotent, so a re-render does no harm.
  if (selected && selected.name !== lastOpened) writeLastReport(selected.name)

  return (
    <PageFrame>
      {dashboards.isPending && <Skeleton className="h-40 w-full" />}
      {!dashboards.isPending && !selected && <EmptyState title="No insights yet" text="Dashboards you can read appear here." />}
      {selected && <InsightsPage dashboard={selected} reports={list} today={today} />}
    </PageFrame>
  )
}
