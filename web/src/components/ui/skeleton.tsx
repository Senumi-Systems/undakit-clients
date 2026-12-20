import { cn } from '@/lib/utils'

// Grey bars shaped like the content they stand for. Static colour; the shimmer comes from [data-skel] in the styles.
// Show skeletons only on first load: callers pass them while there is no data yet (isPending && !data), never over cached rows.
export function Skeleton({ className, width }: { className?: string; width?: string }) {
  return <span data-skel="" aria-hidden="true" className={cn('block h-4', className)} style={width ? { width } : undefined} />
}

const barWidths = ['70%', '50%', '85%', '40%']

// Table-shaped placeholder: an optional check box, then one bar per column, at the row height of the density setting.
// The bars appear after 300 ms (a CSS delay), so a fast load never flashes them.
export function SkeletonRows({ label, rows = 8, columns = 4, className }: { label: string; rows?: number; columns?: number; className?: string }) {
  return (
    <div role="status" aria-label={`Loading ${label}…`} className={cn('flex flex-col animate-[ws-skel-show_1ms_linear_300ms_both]', className)}>
      {Array.from({ length: rows }, (_, row) => (
        <div key={row} className="flex h-[var(--ws-row-h)] items-center gap-[var(--ws-cell-px)] border-b border-ws-line-faint px-3">
          <span data-skel="" aria-hidden="true" className="block size-[18px] shrink-0" />
          {Array.from({ length: columns }, (_, column) => (
            <span key={column} data-skel="" aria-hidden="true" className="block h-3 min-w-0 flex-1" style={{ maxWidth: barWidths[(row + column) % barWidths.length] }} />
          ))}
        </div>
      ))}
    </div>
  )
}
