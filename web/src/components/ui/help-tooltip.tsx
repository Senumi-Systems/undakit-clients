import type { ReactNode } from 'react'
import { CircleHelp } from 'lucide-react'
import { Label } from '@/components/ui/label'
import { Tooltip } from '@/components/ui/tooltip'
import { cn } from '@/lib/utils'

export function HelpTooltip({
  label,
  children,
  className,
}: {
  label: string
  children: ReactNode
  className?: string
}) {
  return (
    <Tooltip label={children}>
      <span
        role="button"
        tabIndex={0}
        aria-label={label}
        onClick={(event) => event.stopPropagation()}
        onKeyDown={(event) => event.stopPropagation()}
        className={cn('inline-flex align-middle text-ws-ink-3 hover:text-ws-ink', className)}
      >
        <CircleHelp className="h-3.5 w-3.5" aria-hidden="true" />
      </span>
    </Tooltip>
  )
}

export function FieldLabelWithHelp({
  label,
  help,
  className,
}: {
  label: string
  help: ReactNode
  className?: string
}) {
  return (
    <Label className={cn('inline-flex items-center gap-1.5', className)}>
      {label}
      <HelpTooltip label={`${label} help`}>{help}</HelpTooltip>
    </Label>
  )
}
