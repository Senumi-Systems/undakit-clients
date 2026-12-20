import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Button } from '@/components/ui/button'
import { DesignIcon } from '@/components/ui/design-icon'
import type { KpiChangeUnit } from '@/components/ui/kpi-model'
import { KpiTile } from '@/components/ui/kpi-tile'
import { Popover } from '@/components/ui/popover'
import { Cluster, Stack } from '@/components/ui/stack'
import { toast } from '@/components/ui/toast'
import { defaultMeasure, measureOf } from '@/components/explore/explore-model'
import { UndakitApiError } from '@/lib/api/client'
import { queryExplore, unpinFromDashboard, type DashboardPin, type ExploreMeasure, type ExploreRecordType } from '@/lib/api/explore'
import { formatDisplayNumber } from '@/lib/formatters'
import { formatCurrency } from '@/lib/site-settings'
import { changeFor, comparisonLabel } from './insights-model'
import { pinnedQuestion, pinnedRequest } from './pinned-model'

export interface PinnedTileProps {
  dashboard: string
  pin: DashboardPin
  record: ExploreRecordType
  /** Today, yyyy-MM-dd: the period the pin's own question names counts from it. */
  today: string
  currency: string
  /** Only the administrator unpins; everyone else sees the tile without a menu. */
  canUnpin: boolean
}

/** A pinned question as one live number over the dashboard's range, with its change and a menu that unpins it. */
export function PinnedTile({ dashboard, pin, record, today, currency, canUnpin }: Readonly<PinnedTileProps>) {
  const measure = measureOf(record, pin.question.measure ?? defaultMeasure(record))
  const question = pinnedQuestion(pin.question, record, today)
  const query = useQuery({
    queryKey: ['insights', 'pin', dashboard, pin.id, question.from, question.to],
    queryFn: ({ signal }) => queryExplore(pinnedRequest(question, record), signal),
    staleTime: 30_000,
    retry: false,
  })
  const value = query.data?.result.rows[0]?.values[0] ?? null
  const previous = query.data?.result.previous?.[0]?.values[0]
  const label = `Pinned · ${pin.label}`
  const change = changeFor(value, previous, changeUnitOf(measure))

  return (
    <Stack className="group relative h-full min-w-0 gap-0 [&>*:first-child]:flex-1">
      <KpiTile
        label={label}
        value={valueText(value, measure, currency)}
        loading={query.isPending}
        good="up"
        {...(change === null ? { change: null } : { change, unit: changeUnitOf(measure), comparedWith: comparisonLabel(question) })}
      />
      {canUnpin && <TileMenu dashboard={dashboard} pin={pin} label={label} />}
    </Stack>
  )
}

// The menu of a pinned tile: Unpin, for the administrator.
function TileMenu({ dashboard, pin, label }: Readonly<{ dashboard: string; pin: DashboardPin; label: string }>) {
  const queryClient = useQueryClient()
  const [open, setOpen] = useState(false)
  const unpin = useMutation({
    mutationFn: () => unpinFromDashboard(dashboard, pin.id),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['insights', 'dashboards'] })
      toast.show({ message: `Unpinned “${pin.label}”.` })
    },
    onError: (failure) => { toast.show({ message: failure instanceof UndakitApiError ? failure.message : 'Couldn’t unpin the tile. Try again.' }) },
  })
  return (
    <Cluster className="absolute right-2 top-2 opacity-0 transition-opacity duration-[120ms] ease-[cubic-bezier(.23,1,.32,1)] motion-reduce:transition-none group-focus-within:opacity-100 group-hover:opacity-100 touch:opacity-100">
      <Popover
        open={open}
        onOpenChange={setOpen}
        kind="menu"
        label={`Menu for ${label}`}
        title={null}
        width={180}
        trigger={
          <Button type="button" variant="quiet" aria-label={`Menu for ${label}`} className="size-7 justify-center rounded-md px-0" onClick={() => { setOpen(!open) }}>
            <DesignIcon name="chevronDown" size={16} />
          </Button>
        }
      >
        <Button type="button" variant="quiet" role="menuitem" disabled={unpin.isPending} className="h-9 w-full justify-start px-2.5" onClick={() => { setOpen(false); unpin.mutate() }}>
          Unpin
        </Button>
      </Popover>
    </Cluster>
  )
}

/** Tiles show whole units, as the other tiles do. */
const WHOLE_UNITS = 0

// Money for a currency measure, a plain count otherwise; a missing value is a dash.
function valueText(value: string | null, measure: ExploreMeasure | undefined, currency: string): string {
  const number = Number(value)
  if (value === null || !Number.isFinite(number)) return '—'
  return measure?.format === 'currency' ? formatCurrency(number, currency, WHOLE_UNITS) : formatDisplayNumber(number)
}

// A count measure changes by its whole difference; everything else by a percent.
function changeUnitOf(measure: ExploreMeasure | undefined): KpiChangeUnit {
  return measure?.format === 'number' ? 'count' : 'percent'
}
