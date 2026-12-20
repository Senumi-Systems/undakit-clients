import type { ReactNode } from 'react'
import { Cluster, Stack } from '@/components/ui/stack'

// The header of every Insights page: the report switcher and the range row (Range and Compare). Ask Assistant is the shell's
// button, which knows the report and range on screen. On phone the range row takes the full width under the switcher;
// from tablet up both sit on one row.
export function InsightsHeader({ switcher, range }: Readonly<{ switcher: ReactNode; range: ReactNode }>) {
  return (
    <Cluster className="flex-wrap items-center gap-x-2.5 gap-y-3">
      <Stack className="order-1 min-w-0 flex-1 gap-0">{switcher}</Stack>
      <Stack className="order-2 w-full min-w-0 gap-0 tablet:w-auto tablet:shrink-0">{range}</Stack>
    </Cluster>
  )
}
