// Text and class rules for the stat tile. Kept out of the component file so it
// exports only components.

// Two tiles a row, and four once the grid is wide enough for four tiles of at least 200 px (4 x 200 + 3 x 10 gaps).
// The grid's container is the wrapper with the kpi container name; the query is on the container, not the viewport.
export const KPI_GRID_CONTAINER = '@container/kpi'
export const KPI_GRID_CLASS = 'grid grid-cols-2 gap-2.5 @[830px]/kpi:grid-cols-4'
// A tile's number is 18 px, and 22 px once the tile is at least 200 px wide. The code beside it is 14 px.
export const KPI_TILE_CONTAINER = '@container/kpi-tile'
export const KPI_VALUE_CLASS = 'flex min-w-0 items-baseline gap-1.5 whitespace-nowrap text-[18px] leading-tight font-bold tabular-nums text-ws-ink @[200px]/kpi-tile:text-[22px]'

/** A money value split into its code and its number: "KES 16,445" is "KES" and "16,445". A value with no code is the number alone. */
export function splitValue(value: string): { code: string | null; number: string } {
  const match = /^([A-Z]{3}) (.+)$/.exec(value)
  if (!match) return { code: null, number: value }
  const [, code, number] = match
  return { code, number }
}

export interface KpiChangeLine {
  text: string
  /** flat is no change at all: muted, with no arrow. */
  tone: 'up' | 'down' | 'flat'
}

/** How a change is written: a percent with one decimal (money), or a whole count of units (counts). */
export type KpiChangeUnit = 'percent' | 'count'

// The comparison in words for the change line: "before" for any period before, else the day named.
function versus(comparedWith: string | undefined): string {
  if (!comparedWith) return ''
  return comparedWith.startsWith('the ') && comparedWith.endsWith(' before') ? ' vs before' : ` vs ${comparedWith}`
}

/**
 * One line: "▲ 4 vs before", "▼ 7.0% vs last Saturday", "▲ 1.6%" with no comparedWith. Percent has one decimal; a count
 * is whole. A change that rounds to zero reads "No change vs before" with no arrow.
 */
export function kpiChangeLine(change: number, comparedWith?: string, unit: KpiChangeUnit = 'percent'): KpiChangeLine {
  const shown = unit === 'count' ? Math.round(change) : Math.round(change * 10) / 10
  const vs = versus(comparedWith)
  if (shown === 0) return { text: `No change${vs}`, tone: 'flat' }
  const up = shown > 0
  const amount = unit === 'count' ? String(Math.abs(shown)) : `${Math.abs(shown).toFixed(1)}%`
  return { text: `${up ? '▲' : '▼'} ${amount}${vs}`, tone: up ? 'up' : 'down' }
}

/** The colour class of a change: success when its direction is the good one for the metric, else red. */
export function kpiToneClass(line: KpiChangeLine, good: 'up' | 'down'): string {
  if (line.tone === 'flat') return 'text-ws-ink-3'
  return line.tone === good ? 'text-ws-success-ink' : 'text-ws-red-ink'
}
