import type { ReactNode } from 'react'
import { cn } from '@/lib/utils'

// Says why there is nothing here and gives the next step. The title names the situation ("No customers match these filters");
// children hold the one action ("Clear filters"). framed draws the dashed box for a whole list or panel; unframed sits inside a table or popover.
export function EmptyState({ icon, title, text, framed = true, children, className }: {
  icon?: ReactNode
  title: string
  text?: string
  framed?: boolean
  children?: ReactNode
  className?: string
}) {
  return (
    <div className={cn('flex flex-col items-center gap-2.5 text-center', framed ? 'rounded-ws-card border border-dashed border-ws-line-control px-6 py-14' : 'px-5 py-10', className)}>
      {icon && <span className="text-ws-ink-3" aria-hidden="true">{icon}</span>}
      <h2 className="m-0 text-[17px] font-semibold">{title}</h2>
      {text && <p className="m-0 max-w-[420px] text-sm text-ws-ink-2">{text}</p>}
      {children && <div className="flex flex-wrap items-center justify-center gap-2">{children}</div>}
    </div>
  )
}
