import { cn } from '@/lib/utils'

/** Bars of a sparkline, each as a percent of the tallest. One path holds every bar, so no list of elements is keyed. */
export function Sparkline({ heights, className }: Readonly<{ heights: readonly number[]; className?: string }>) {
  const bars = heights.map((height, index) => `M${String(index * 4)} ${String(100 - height)}h3v${String(height)}h-3z`).join('')
  const width = String(Math.max(heights.length * 4 - 1, 1))
  return (
    <svg aria-hidden="true" focusable="false" viewBox={`0 0 ${width} 100`} preserveAspectRatio="none" className={cn('h-12 w-full text-ws-accent', className)}>
      <path d={bars} fill="currentColor" />
    </svg>
  )
}
