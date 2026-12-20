// One series as a line, with an optional dashed series behind it (the period before). Three value ticks on the left,
// the first and last labels on the x axis. The plot scales to its box; its labels are HTML, so they stay at the size
// the design sets on a phone as well as on a desktop. The caller picks the ticks and the labels.

export interface LinePoint {
  value: number
  /** The period before at the same position, or null when it has none. */
  before: number | null
}

export interface LineChartProps {
  label: string
  points: readonly LinePoint[]
  /** Value ticks from the top down; the first one is the top of the scale. */
  ticks: readonly number[]
  formatTick: (value: number) => string
  startLabel: string
  endLabel: string
}

const PLOT_HEIGHT = 190

// The plot works in percentages of its box, so the lines fill it whatever its width; strokes keep their pixel width.
export function LineChart({ label, points, ticks, formatTick, startLabel, endLabel }: Readonly<LineChartProps>) {
  const top = ticks[0] ?? 1
  const x = (index: number) => (points.length <= 1 ? 50 : (index / (points.length - 1)) * 100)
  const y = (value: number) => 100 - (value / (top || 1)) * 100
  const path = (pick: (point: LinePoint) => number | null) =>
    points.reduce((acc, point, index) => {
      const value = pick(point)
      if (value === null) return acc
      return `${acc}${acc === '' ? 'M' : 'L'}${x(index).toFixed(2)},${y(value).toFixed(2)} `
    }, '')
  const hasBefore = points.some((point) => point.before !== null)
  return (
    <div role="img" aria-label={label} className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-2">
      <div className="relative" style={{ height: PLOT_HEIGHT }}>
        {ticks.map((tick) => (
          <span key={tick} className="absolute right-0 -translate-y-1/2 text-[11px] leading-none whitespace-nowrap text-ws-ink-3" style={{ top: `${String(y(tick))}%` }}>
            {formatTick(tick)}
          </span>
        ))}
      </div>
      <div className="relative min-w-0" style={{ height: PLOT_HEIGHT }}>
        <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true" className="absolute inset-0 size-full overflow-visible">
          {ticks.map((tick) => (
            <line key={tick} x1={0} x2={100} y1={y(tick)} y2={y(tick)} vectorEffect="non-scaling-stroke" className="stroke-ws-line" strokeWidth={1} />
          ))}
          {hasBefore && <path d={path((point) => point.before)} vectorEffect="non-scaling-stroke" fill="none" className="stroke-ws-line-2" strokeWidth={2} strokeDasharray="6 5" />}
          <path d={path((point) => point.value)} vectorEffect="non-scaling-stroke" fill="none" className="stroke-ws-accent" strokeWidth={2.5} strokeLinejoin="round" strokeLinecap="round" />
        </svg>
      </div>
      <div aria-hidden="true" />
      <div className="relative mt-1.5 h-3.5 min-w-0">
        {points.length > 0 && <span className="absolute left-0 text-[11px] leading-none whitespace-nowrap text-ws-ink-3">{startLabel}</span>}
        {points.length > 1 && <span className="absolute right-0 text-[11px] leading-none whitespace-nowrap text-ws-ink-3">{endLabel}</span>}
      </div>
    </div>
  )
}
