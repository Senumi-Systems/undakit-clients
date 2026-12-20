import { useId, type ReactNode } from 'react'
import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/textarea'
import { AiDraftLabel } from './AiDraftLabel'

// Plans wait this long for a person before they lapse.
export const PLAN_EXPIRY_MS = 24 * 60 * 60 * 1000

export interface PlanItem {
  id: string
  label: string
  /** Secondary line in monospace, such as a phone number. */
  detail?: string
  /** Right-aligned figure, such as an amount. */
  value?: string
}

export interface PlanApprovalCardProps {
  /** States the action with its count, for example "Send 14 WhatsApp reminders". */
  title: string
  /** Number of items the plan will act on. The approve button repeats it. */
  count: number
  /** Overrides the approve label. Default: "Approve and send {count}". */
  approveLabel?: string
  /** Records and filters used, and the total: a ReactNode so callers can link the filter. */
  scope: ReactNode
  /** The content the plan will send or write. */
  preview: string
  onPreviewChange: (text: string) => void
  editing: boolean
  onEditingChange: (editing: boolean) => void
  /** True once a person has edited the draft. Removes the AI draft pill. */
  edited?: boolean
  /** Summary of the expandable list, for example "See the 14 customers". */
  listLabel: string
  items: PlanItem[]
  /** Says what happens on approval and what cannot be undone. */
  safety: ReactNode
  /** When the plan lapses. Use createdAt plus PLAN_EXPIRY_MS. */
  expiresAt: Date
  /** Current time, injected for tests. Defaults to now. */
  now?: Date
  onApprove: () => void
  onCancel: () => void
}

function formatExpiry(date: Date): string {
  return new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' }).format(date)
}

/**
 * A plan the agent wants a person to approve before it changes data or contacts anyone.
 * Approve comes first and repeats the count. Escape never approves: no key binds to approve.
 */
export function PlanApprovalCard({ title, count, approveLabel, scope, preview, onPreviewChange, editing, onEditingChange, edited = false, listLabel, items, safety, expiresAt, now = new Date(), onApprove, onCancel }: PlanApprovalCardProps) {
  const titleId = useId()
  const messageId = useId()
  const expired = now.getTime() >= expiresAt.getTime()

  return (
    <section aria-labelledby={titleId} className="flex flex-col gap-2.5 rounded-[14px] border-[1.5px] border-ws-amber-ink bg-ws-paper p-3.5 data-[expired]:border-ws-line" data-expired={expired || undefined}>
      <div className="flex items-baseline gap-2">
        <h3 id={titleId} className="m-0 flex-1 text-[15px] font-semibold text-ws-ink">{title}</h3>
        <AiDraftLabel reviewed={edited} />
      </div>
      <p className="m-0 text-[13px] text-ws-ink-2">{scope}</p>

      {editing ? (
        <label htmlFor={messageId} className="flex flex-col gap-1">
          <span className="text-[13px] font-semibold text-ws-ink-2">Message</span>
          <Textarea id={messageId} rows={3} value={preview} onChange={(event) => onPreviewChange(event.target.value)} className="min-h-20 text-base" />
        </label>
      ) : (
        <blockquote className="m-0 rounded-[10px] bg-ws-surface-2 px-3 py-2.5 text-[13px] text-ws-ink">{preview}</blockquote>
      )}

      <details className="text-[13px] text-ws-ink">
        <summary className="cursor-pointer font-semibold">{listLabel}</summary>
        <ul className="m-0 mt-2 flex list-none flex-col gap-1 p-0">
          {items.map((item) => (
            <li key={item.id} className="flex gap-2">
              <span className="flex-1">{item.label}</span>
              {item.detail && <span className="font-mono text-xs text-ws-ink-3">{item.detail}</span>}
              {item.value && <span className="tabular-nums">{item.value}</span>}
            </li>
          ))}
        </ul>
      </details>

      <p className="m-0 text-xs text-ws-ink-3">{safety}</p>

      {expired ? (
        <p className="m-0 text-xs font-semibold text-ws-red-ink">This plan expired before it was approved. Nothing was sent.</p>
      ) : (
        <p className="m-0 text-xs text-ws-ink-3">Expires {formatExpiry(expiresAt)}</p>
      )}

      <div className="flex flex-wrap gap-2">
        <Button variant="primary" className="flex-1 basis-40" onClick={onApprove} disabled={expired}>
          {approveLabel ?? `Approve and send ${count}`}
        </Button>
        <Button variant="secondary" onClick={() => onEditingChange(!editing)} disabled={expired}>
          {editing ? 'Done editing' : 'Edit message'}
        </Button>
        <Button variant="quiet" onClick={onCancel}>Cancel</Button>
      </div>
    </section>
  )
}
