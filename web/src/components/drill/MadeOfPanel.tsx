import { useQuery } from '@tanstack/react-query'
import { Alert } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { CardDescription } from '@/components/ui/card'
import { DesignIcon } from '@/components/ui/design-icon'
import { Drawer } from '@/components/ui/drawer'
import { Skeleton } from '@/components/ui/skeleton'
import { Cluster, Inline, Stack } from '@/components/ui/stack'
import { queryMetrics, type MetricPart, type MetricSummary, type MetricValue } from '@/lib/api/insights'
import { DRILL_UNAVAILABLE, PANEL_WIDTH, plainEngineError } from './drill-model'
import { formulaOf, partSign } from './made-of-model'

interface MadeOfPanelProps {
  /** The derived or ratio metric the tile shows; its parts are listed. */
  metric: MetricSummary
  labelOf: (metric: string) => string
  /** The value as the tile shows it, for the metric or one of its parts. */
  format: (metric: string, value: MetricValue | undefined) => string
  from: string
  to: string
  /** "1 Sep – 21 Nov 2026". */
  rangeText: string
  /** A tapped part and the shop's time zone from the same answer as the figures: the caller opens that part's records. */
  onOpenPart: (part: MetricPart, timeZone: string) => void
  onClose: () => void
}

/** The formula of a derived or ratio number, with each part's value for the same range. A part opens its own records. */
export function MadeOfPanel({ metric, labelOf, format, from, to, rangeText, onOpenPart, onClose }: Readonly<MadeOfPanelProps>) {
  const parts = metric.parts ?? []
  const names = [metric.name, ...parts.map((part) => part.metric)]
  // One answer for the metric and every part, over the same range the tile reads.
  const query = useQuery({
    queryKey: ['insights', 'made-of', names, from, to],
    queryFn: ({ signal }) => queryMetrics({ metrics: names, from, to, grain: 'range' }, signal),
    staleTime: 30_000,
    retry: false,
  })
  const values = query.data?.rows[0]?.values ?? []
  const timeZone = query.data?.timeZone ?? ''
  const label = labelOf(metric.name)
  const formula = formulaOf(label, parts, labelOf)
  return (
    <Drawer open onClose={onClose} kind="dialog" label={`Made of ${label}`} title={label} width={PANEL_WIDTH} bottomOnPhone>
      <Stack className="gap-3 px-5 py-3">
        <CardDescription className="text-[13px]">{rangeText}</CardDescription>
        {query.isPending && <Stack role="status" aria-label="Loading the parts"><Skeleton className="h-[160px] w-full" /></Stack>}
        {query.error && <Alert tone="danger" summary={plainEngineError(query.error, DRILL_UNAVAILABLE)} />}
        {query.data && (
          <>
            <Stack className="gap-1">
              <Inline data-one-line className="text-[28px] leading-9 font-bold tabular-nums text-ws-ink">{format(metric.name, values[0])}</Inline>
              {formula && <CardDescription className="text-[13px]">{formula}</CardDescription>}
            </Stack>
            <Stack className="gap-0">
              {parts.map((part, index) => (
                <Button key={`${part.metric}-${String(index)}`} type="button" variant="quiet" block className="h-auto min-h-12 rounded-none border-b border-ws-line-faint py-2 text-left" onClick={() => { onOpenPart(part, timeZone) }}>
                  <Cluster className="w-full flex-nowrap gap-3">
                    <Inline aria-hidden="true" className="w-4 shrink-0 text-center text-sm font-semibold text-ws-ink-3">{partSign(part, index)}</Inline>
                    <Inline data-ellipsis="ok" className="block min-w-0 flex-1 truncate text-sm font-semibold text-ws-ink">{labelOf(part.metric)}</Inline>
                    <Inline className="shrink-0 text-right text-sm font-semibold tabular-nums">{format(part.metric, values[index + 1])}</Inline>
                    <DesignIcon name="chevronLeft" size={16} className="shrink-0 rotate-180 text-ws-ink-3" />
                  </Cluster>
                </Button>
              ))}
            </Stack>
          </>
        )}
      </Stack>
    </Drawer>
  )
}
