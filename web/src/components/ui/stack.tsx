import type { HTMLAttributes } from 'react'
import { cn } from '@/lib/utils'

// Plain layout boxes for feature pages: a column, a wrapping row, and a grid. Spacing only; no look of their own.

export function Stack({ className, ...props }: Readonly<HTMLAttributes<HTMLDivElement>>) {
  return <div className={cn('flex min-w-0 flex-col gap-3', className)} {...props} />
}

export function Cluster({ className, ...props }: Readonly<HTMLAttributes<HTMLDivElement>>) {
  return <div className={cn('flex min-w-0 flex-wrap items-center gap-2.5', className)} {...props} />
}

export function Grid({ className, ...props }: Readonly<HTMLAttributes<HTMLDivElement>>) {
  return <div className={cn('grid min-w-0 gap-2.5', className)} {...props} />
}

/** Inline text inside a line of text: a span with no box of its own. */
export function Inline({ className, ...props }: Readonly<HTMLAttributes<HTMLSpanElement>>) {
  return <span className={cn(className)} {...props} />
}
