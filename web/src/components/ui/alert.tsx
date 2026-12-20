import type { ReactNode } from 'react'
import { CircleAlert, CircleCheck, Info, TriangleAlert, type LucideIcon } from 'lucide-react'
import { cn } from '@/lib/utils'

export type AlertTone = 'danger' | 'warning' | 'info' | 'success'

const toneClass: Record<AlertTone, string> = {
  danger: 'border border-ws-red-tint bg-ws-red-wash text-ws-red-ink',
  warning: 'bg-ws-amber-tint text-ws-amber-ink',
  info: 'bg-ws-info-tint text-ws-info-ink',
  success: 'bg-ws-success-tint text-ws-success-ink',
}

const toneIcon: Record<AlertTone, LucideIcon> = { danger: CircleAlert, warning: TriangleAlert, info: Info, success: CircleCheck }

// Tinted box for a problem or situation, with the next step and an optional action.
// role="alert" announces a new problem. existing={true} uses role="status" for a state that was already on screen.
// Stack at most two alerts on one screen.
export function Alert({ tone = 'danger', summary, next, action, existing = false, id, className, children }: {
  tone?: AlertTone
  summary: ReactNode
  next?: ReactNode
  action?: ReactNode
  existing?: boolean
  id?: string
  className?: string
  children?: ReactNode
}) {
  const Icon = toneIcon[tone]
  return (
    <div id={id} role={existing ? 'status' : 'alert'} className={cn('flex items-start gap-3 rounded-ws-card px-3.5 py-3 text-sm', toneClass[tone], className)}>
      <Icon aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
      <div className="flex min-w-0 flex-1 flex-col gap-1.5">
        <strong className="font-bold">{summary}</strong>
        {next && <span>{next}</span>}
        {children}
        {action && <div className="pt-1">{action}</div>}
      </div>
    </div>
  )
}
