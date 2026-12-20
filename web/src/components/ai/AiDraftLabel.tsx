import { Badge } from '@/components/ui/badge'
import { cn } from '@/lib/utils'

export interface AiSource {
  label: string
  /** Link to the records or filter used. Without one the source shows as plain text. */
  href?: string
}

export interface AiDraftLabelProps {
  /** Records and filters the agent used. Shown as a "Used" line; links when href is given. */
  sources?: AiSource[]
  /** Set once a person has edited or approved the content. The "AI draft" pill goes; the sources stay. */
  reviewed?: boolean
  className?: string
}

const sourcePill = 'inline-flex items-center gap-1 h-[22px] px-2 rounded-full text-xs font-semibold bg-ws-surface-2 text-ws-ink border border-ws-line no-underline'

/** Marks generated content as a draft, next to its title. Read as part of the title; not focusable. */
export function AiDraftLabel({ sources = [], reviewed = false, className }: AiDraftLabelProps) {
  if (reviewed && sources.length === 0) return null
  return (
    <span className={cn('inline-flex flex-wrap items-center gap-2', className)}>
      {!reviewed && <Badge tone="info" dot={false}>AI draft</Badge>}
      {sources.length > 0 && (
        <span className="flex flex-wrap items-center gap-1.5">
          <span className="text-xs text-ws-ink-3">Used</span>
          {sources.map((source) =>
            source.href ? (
              <a key={source.label} href={source.href} className={sourcePill}>{source.label}</a>
            ) : (
              <span key={source.label} className={sourcePill}>{source.label}</span>
            ),
          )}
        </span>
      )}
    </span>
  )
}
