import { useEffect, useRef, useState, type KeyboardEvent } from 'react'
import type { RequestView } from '@/generated/engine-v2'
import { Button } from '@/components/ui/button'
import { DesignIcon } from '@/components/ui/design-icon'
import { Field } from '@/components/ui/field'
import { Kbd } from '@/components/ui/kbd'
import { Textarea } from '@/components/ui/textarea'
import { cn } from '@/lib/utils'
import { firstName } from './approval-model'

const MIN_REASON_LENGTH = 10

export interface ApprovalItemProps {
  request: RequestView
  /** Approve was pressed: the content fades, then the row collapses (page drives the timing). */
  folding: boolean
  /** A decision for this row is in flight. */
  busy: boolean
  /** The reason field is open inside this row. */
  rejecting: boolean
  onApprove: () => void
  onRejectOpenChange: (open: boolean) => void
  onReject: (reason: string) => void
}

// TODO(design-data): the amount (KES) and the kind label (Expense claim) are drawn but RequestView has neither; add them to the Engine contract.
// One waiting request: title, who asked and why, Reject and Approve. Reject opens a reason field inside the row (no dialog):
// the field takes focus, Enter sends, Esc or Cancel closes it and focus returns to Reject.
export function ApprovalItem({ request, folding, busy, rejecting, onApprove, onRejectOpenChange, onReject }: ApprovalItemProps) {
  const headingId = `approval-${request.id}`
  const reasonId = `approval-reason-${request.id}`
  const asked = new Date(request.created_at).toLocaleString()
  const who = firstName(request.requester)
  const [reason, setReason] = useState('')
  const [reasonError, setReasonError] = useState<string | null>(null)
  const reasonRef = useRef<HTMLTextAreaElement>(null)
  const rejectRef = useRef<HTMLButtonElement>(null)
  const returnFocus = useRef(false)
  const length = reason.trim().length

  useEffect(() => {
    if (rejecting) {
      reasonRef.current?.focus()
    } else if (returnFocus.current) {
      returnFocus.current = false
      rejectRef.current?.focus()
    }
  }, [rejecting])

  const cancel = () => {
    returnFocus.current = true
    setReason('')
    setReasonError(null)
    onRejectOpenChange(false)
  }

  const send = () => {
    if (length < MIN_REASON_LENGTH) {
      setReasonError(`Say why in a few words, at least 10 letters. ${who} will read it.`)
      return
    }
    onReject(reason.trim())
  }

  const onReasonKey = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === 'Escape') {
      event.preventDefault()
      event.stopPropagation()
      cancel()
    } else if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) {
      event.preventDefault()
      send()
    }
  }

  return (
    <div
      className={cn(
        'grid grid-rows-[1fr] transition-[grid-template-rows] duration-[220ms] ease-[cubic-bezier(.23,1,.32,1)] motion-reduce:transition-none',
        folding && 'grid-rows-[0fr] delay-[160ms]',
      )}
    >
      <div className="min-h-0 overflow-hidden">
        <article
          aria-labelledby={headingId}
          className={cn(
            'flex flex-wrap items-center gap-x-4 gap-y-2.5 rounded-ws-card border border-ws-line bg-ws-paper px-3.5 py-3 transition-[opacity,border-color,box-shadow] duration-[160ms] ease-[cubic-bezier(.23,1,.32,1)] motion-reduce:transition-none',
            folding && 'opacity-0',
            rejecting && 'border-ws-accent shadow-[0_0_0_1px_var(--ws-accent)]',
          )}
        >
          <span className="grid size-9 shrink-0 place-items-center rounded-[10px] bg-ws-surface-2 text-ws-ink-2">
            <DesignIcon name="flag" size={18} />
          </span>
          <div className="flex min-w-0 flex-1 basis-[260px] flex-col gap-0.5">
            <h3 id={headingId} className="m-0 text-[15px] font-bold text-ws-ink">{request.title}</h3>
            {request.message && <p className="m-0 text-sm text-ws-ink-2">{request.message}</p>}
            <p className="m-0 text-xs text-ws-ink-3">{`${who} (${request.requester}), ${asked}`}</p>
          </div>
          {rejecting ? (
            <div className="flex w-full flex-wrap items-start gap-2">
              <div className="min-w-[280px] flex-1">
                <Field
                  id={reasonId}
                  label="Why are you rejecting it? They’ll see this."
                  mark="required"
                  hint={`${length} of ${MIN_REASON_LENGTH} characters`}
                  error={reasonError}
                >
                  <Textarea
                    ref={reasonRef}
                    rows={2}
                    className="min-h-11 resize-none"
                    value={reason}
                    onChange={(event) => {
                      setReason(event.target.value)
                      setReasonError(null)
                    }}
                    onKeyDown={onReasonKey}
                  />
                </Field>
              </div>
              <div className="flex gap-1.5 pt-[22px]">
                <Button variant="secondary" onClick={cancel}>
                  Cancel<Kbd keys="Esc" />
                </Button>
                <Button variant="danger-quiet" disabled={busy} onClick={send}>
                  Reject request<Kbd keys="Enter" />
                </Button>
              </div>
            </div>
          ) : (
            <div className="flex shrink-0 gap-1.5">
              <Button ref={rejectRef} variant="secondary" disabled={busy || folding} onClick={() => onRejectOpenChange(true)} aria-keyshortcuts="R">
                Reject<Kbd keys="R" />
              </Button>
              <Button variant="primary" disabled={busy || folding} onClick={onApprove} aria-keyshortcuts="A" data-approve-id={request.id}>
                Approve<Kbd keys="A" inverse />
              </Button>
            </div>
          )}
        </article>
      </div>
    </div>
  )
}
