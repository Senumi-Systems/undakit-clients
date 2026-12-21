import type { ReactNode } from 'react'
import { Cluster, Stack } from '@/components/ui/stack'

// The header of every Insights page: the report switcher and the range row (Range and Compare). Ask Assistant is the shell's
// button, which knows the report and range on screen. On phone the range row takes the full width under the switcher;
// from tablet up both sit on one row.
export function InsightsHeader({ switcher, range, actions, className }: Readonly<{ switcher: ReactNode; range: ReactNode; actions?: ReactNode; className?: string }>) {
  return (
    <Stack className={`min-w-0 gap-3 ${className ?? ''}`}>
      <Cluster className="items-center justify-between gap-2.5">
        <Stack className="min-w-0 flex-1 gap-0">{switcher}</Stack>
        {actions !== undefined && actions !== null ? <Cluster className="insights-print-actions shrink-0 justify-end">{actions}</Cluster> : null}
      </Cluster>
      <Stack className="insights-print-range-controls min-w-0 gap-0">{range}</Stack>
    </Stack>
  )
}
