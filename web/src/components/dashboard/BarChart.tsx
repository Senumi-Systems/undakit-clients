import { formatDisplayNumber } from '@/lib/formatters'

export interface BarChartProps {
  /** Card label; the start of the accessible name. */
  label: string
  /** Formatted category per bar, in order. */
  categories: string[]
  /** Value per bar; null, NaN or negative values draw no bar. */
  values: Array<number | null>
}

const VIEW_WIDTH = 280
const VIEW_HEIGHT = 110
const BASELINE = 96
const PLOT_HEIGHT = 92
const LABEL_Y = 108
const INSET = 8
const SPAN = 260
const MAX_BAR_WIDTH = 26
const MAX_GAP = 13

/** Bar width, gap and start x so `count` bars sit centred inside the 280-unit view. */
function barLayout(count: number) {
  const n = Math.max(1, count)
  const gap = Math.min(MAX_GAP, SPAN / n / 2)
  const width = Math.min(MAX_BAR_WIDTH, (SPAN - gap * (n - 1)) / n)
  const used = width * n + gap * (n - 1)
  return { width, step: width + gap, start: INSET + (SPAN - used) / 2 }
}

const ISO_DATE = /^(\d{4})-(\d{2})-(\d{2})(?:[T ].*)?$/
const WEEK_ROWS = 7

/** The local calendar day of an ISO date (optionally with time), or undefined when it is not a real date. */
function parseIsoDay(name: string): Date | undefined {
  const match = ISO_DATE.exec(name)
  if (!match) return undefined
  const [year, month, day] = [Number(match[1]), Number(match[2]), Number(match[3])]
  const date = new Date(year, month - 1, day)
  if (date.getFullYear() !== year || date.getMonth() !== month - 1 || date.getDate() !== day) return undefined
  return date
}

/**
 * Axis label for one category. An ISO date shows its weekday initial for a week of rows or its day
 * of month otherwise; the date is read as local, not UTC. Anything else keeps the first three characters.
 */
function categoryLabel(name: string, rowCount: number): string {
  const date = parseIsoDay(name)
  if (!date) return name.slice(0, 3)
  const options: Intl.DateTimeFormatOptions = rowCount <= WEEK_ROWS ? { weekday: 'narrow' } : { day: 'numeric' }
  return new Intl.DateTimeFormat(undefined, options).format(date)
}

/** The full name screen readers hear for a category: a readable date for ISO dates, otherwise the name. */
function categoryName(name: string): string {
  const date = parseIsoDay(name)
  return date ? new Intl.DateTimeFormat(undefined, { weekday: 'long', day: 'numeric', month: 'short' }).format(date) : name
}

const round = (value: number) => Math.round(value * 100) / 100
const isNumber = (value: number | null) => typeof value === 'number' && Number.isFinite(value)

/** Designed inline-SVG bar chart: one rounded bar per row, the last bar in the accent colour. */
export function BarChart({ label, categories, values }: BarChartProps) {
  const numbers = values.map((value) => (isNumber(value) ? (value as number) : 0))
  const max = Math.max(0, ...numbers)
  const heights = numbers.map((value) => (max > 0 ? round(Math.min(PLOT_HEIGHT, Math.max(0, (value / max) * PLOT_HEIGHT))) : 0))
  const { width, step, start } = barLayout(categories.length)
  const top = values.some(isNumber) ? numbers.indexOf(max) : -1
  const ariaLabel = top < 0 ? label : `${label}, highest ${categoryName(categories[top])} at ${formatDisplayNumber(max)}`
  return (
    <svg viewBox={`0 0 ${VIEW_WIDTH} ${VIEW_HEIGHT}`} width="100%" height={VIEW_HEIGHT} role="img" aria-label={ariaLabel} className="block">
      <line x1={0} y1={BASELINE} x2={VIEW_WIDTH} y2={BASELINE} style={{ stroke: 'var(--ws-line)' }} />
      {categories.map((name, index) => {
        const x = start + index * step
        const isLast = index === categories.length - 1
        return (
          <g key={index}>
            <rect x={round(x)} y={round(BASELINE - heights[index])} width={round(width)} height={heights[index]} rx={4} style={{ fill: isLast ? 'var(--ws-accent)' : 'var(--ws-line-strong)' }} />
            <text x={round(x + width / 2)} y={LABEL_Y} textAnchor="middle" style={{ fontSize: '9px', fill: 'var(--ws-ink-3)' }}>
              {categoryLabel(name, categories.length)}
            </text>
          </g>
        )
      })}
    </svg>
  )
}
