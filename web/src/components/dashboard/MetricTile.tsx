import { Link } from '@tanstack/react-router'

export type MetricTone = 'up' | 'down' | 'warn' | 'neutral'

export interface MetricTileProps {
  label: string
  value: string
  note?: string
  tone?: MetricTone
  /** Record type to link to (`/workspace/$doctype`). Makes the whole tile a link. */
  doctype?: string
  loading?: boolean
}

const frame = 'flex flex-col gap-0.5 p-3.5 rounded-ws-card bg-ws-paper border border-ws-line'

const noteTone: Record<MetricTone, string> = {
  up: 'text-ws-success-ink',
  down: 'text-ws-red-ink',
  warn: 'text-ws-amber-ink',
  neutral: 'text-ws-ink-3',
}

// Chevron up for an increase, mirrored for a decrease; other tones show no arrow.
const trendPath: Partial<Record<MetricTone, string>> = {
  up: 'M5 12l5-5 5 5',
  down: 'M5 8l5 5 5-5',
}

/** One designed tile for a single number: label, value and an optional tone-coloured note. */
export function MetricTile({ label, value, note, tone = 'neutral', doctype, loading }: MetricTileProps) {
  if (loading) {
    return <span data-skel className="block h-[60px] w-full" aria-busy="true" aria-label={`Loading ${label}`} />
  }
  const arrow = note ? trendPath[tone] : undefined
  const body = (
    <>
      <span className="text-xs text-ws-ink-3">{label}</span>
      <span className="text-[22px] font-bold tabular-nums text-ws-ink">{value}</span>
      {note && (
        <span className={`flex items-center gap-1 text-xs ${noteTone[tone]}`}>
          {arrow && (
            <svg width="14" height="14" viewBox="0 0 20 20" aria-hidden="true" className="shrink-0" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
              <path d={arrow} />
            </svg>
          )}
          {note}
        </span>
      )}
    </>
  )
  if (doctype) {
    return (
      <Link to="/workspace/$doctype" params={{ doctype }} className={`${frame} transition-colors hover:border-ws-line-strong focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ws-accent`}>
        {body}
      </Link>
    )
  }
  return <div className={frame}>{body}</div>
}
