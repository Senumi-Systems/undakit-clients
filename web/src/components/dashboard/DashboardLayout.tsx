import { Children, type ReactNode } from 'react'

function columnsFor(tiles: number) {
  if (tiles <= 1) return 'sm:grid-cols-1'
  if (tiles === 2) return 'sm:grid-cols-2'
  if (tiles === 3) return 'sm:grid-cols-2 lg:grid-cols-3'
  return 'sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4'
}

interface MetricRowProps {
  children: ReactNode
  /** Names the row for assistive tech. */
  label?: string
}

/**
 * Metric tiles in a grid of 2 to 4 from sm (never more columns than tiles). Below sm the row
 * becomes one sideways scroller that snaps tile by tile and keeps its scrollbar hidden.
 */
export function MetricRow({ children, label = 'Metrics' }: MetricRowProps) {
  const tiles = Children.toArray(children).length
  return (
    <div
      role="region"
      aria-label={label}
      tabIndex={0}
      className={`ws-scroll-row flex snap-x snap-mandatory gap-1.5 overflow-x-auto sm:grid sm:gap-2 sm:snap-none sm:overflow-visible ${columnsFor(tiles)}`}
    >
      {Children.map(children, (tile) => (
        <div className="min-w-0 flex-[0_0_70%] snap-start">{tile}</div>
      ))}
    </div>
  )
}

/** The chart beside its insights panel from lg; one column below lg. */
export function ChartRow({ children }: { children: ReactNode }) {
  return <div className="grid gap-2 lg:grid-cols-[1.4fr_1fr] [&>*]:min-w-0">{children}</div>
}
