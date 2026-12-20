import { useEffect, useId, useRef, useState, type FormEvent, type KeyboardEvent, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { Button } from './primitives'
import { Textarea } from './textarea'
import { cn } from '@/lib/utils'

export interface ConfirmDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  /** A question or the action: "Delete 3 customers?". */
  title: string
  description: ReactNode
  children?: ReactNode
  /** The primary button repeats the verb. */
  confirmLabel?: string
  cancelLabel?: string
  /** destructive: alertdialog, filled red confirm. audited: standard look, reason field first. */
  variant?: 'destructive' | 'default'
  /** Audited: the change needs a reason of at least `minLength` characters. The reason is passed to onConfirm. */
  audited?: { label: string; minLength?: number }
  onConfirm: (reason?: string) => void | Promise<void>
  loading?: boolean
  confirmDisabled?: boolean
  confirmButtonId?: string
}

export const AUDIT_MIN = 10
const PANEL_WIDTH = 480

/**
 * The one dialog for decisions: confirm, cancel, or give a reason. Scrim, centred panel
 * (bottom sheet on short phone content, full screen with a reason field). Focus goes to
 * the reason field or the primary button and Tab stays inside. Esc cancels; Enter submits
 * when valid. Body scroll is locked while open.
 */
export function ConfirmDialog({
  open,
  onOpenChange,
  title,
  description,
  children,
  confirmLabel = 'Delete',
  cancelLabel = 'Cancel',
  variant = 'destructive',
  audited,
  onConfirm,
  loading = false,
  confirmDisabled = false,
  confirmButtonId,
}: ConfirmDialogProps) {
  const id = useId()
  const panel = useRef<HTMLFormElement>(null)
  const cancel = useRef<HTMLButtonElement>(null)
  const [reason, setReason] = useState('')
  const [touched, setTouched] = useState(false)
  const minLength = audited ? (audited.minLength ?? AUDIT_MIN) : 0
  const reasonOk = !audited || reason.trim().length >= minLength
  const blocked = loading || confirmDisabled || !reasonOk

  useEffect(() => {
    if (!open) return
    const opener = document.activeElement
    if (import.meta.env.DEV && document.querySelector('[aria-modal="true"]')) {
      console.warn('ConfirmDialog: opened from inside another dialog. Close the first one first.')
    }
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    // A field takes focus first. Otherwise a destructive confirm starts on Cancel, so Enter cannot delete by accident.
    const field = panel.current?.querySelector<HTMLElement>('[data-autofocus], textarea, input:not([disabled])')
    const target = field ?? (variant === 'destructive' ? cancel.current : panel.current?.querySelector<HTMLElement>('button[type="submit"]'))
    target?.focus()
    return () => {
      document.body.style.overflow = previousOverflow
      if (opener instanceof HTMLElement && opener.isConnected) opener.focus()
    }
  }, [open, variant])

  useEffect(() => {
    if (!open) return
    const onKeyDown = (event: globalThis.KeyboardEvent) => {
      if (event.key === 'Escape') onOpenChange(false)
    }
    document.addEventListener('keydown', onKeyDown)
    return () => document.removeEventListener('keydown', onKeyDown)
  }, [open, onOpenChange])

  if (!open) return null

  const submit = () => {
    setTouched(true)
    if (blocked) return
    void onConfirm(audited ? reason.trim() : undefined)
  }
  const onSubmit = (event: FormEvent) => {
    event.preventDefault()
    submit()
  }

  // Tab stays inside the panel.
  const onKeyDown = (event: KeyboardEvent<HTMLFormElement>) => {
    if (event.key !== 'Tab' || !panel.current) return
    const items = Array.from(panel.current.querySelectorAll<HTMLElement>('button:not([disabled]), textarea, input:not([disabled])'))
    const first = items[0]
    const last = items[items.length - 1]
    if (!first || !last) return
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault()
      last.focus()
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault()
      first.focus()
    }
  }

  const count = reason.trim().length
  const error = touched && !reasonOk ? `Add at least ${minLength} characters.` : undefined

  return createPortal(
    <div className="fixed inset-0 z-[70] flex items-center justify-center bg-[rgba(15,15,18,0.4)] p-4 max-tablet:items-end max-tablet:p-0">
      <form
        ref={panel}
        role={variant === 'destructive' ? 'alertdialog' : 'dialog'}
        aria-modal="true"
        aria-labelledby={`${id}-title`}
        aria-describedby={`${id}-description`}
        onSubmit={onSubmit}
        onKeyDown={onKeyDown}
        style={{ width: PANEL_WIDTH }}
        className={cn(
          'flex max-h-[calc(100dvh-2rem)] max-w-full flex-col gap-4 overflow-hidden rounded-[16px] bg-ws-paper p-5 shadow-[0_24px_60px_var(--ws-shade-3)] animate-[ws-in_160ms_ease-out] motion-reduce:animate-none',
          'max-tablet:w-full max-tablet:max-h-[92dvh] max-tablet:rounded-b-none max-tablet:rounded-t-[20px]',
          audited && 'max-tablet:h-dvh max-tablet:max-h-none max-tablet:rounded-none',
        )}
      >
        <div className="flex flex-col gap-1.5">
          <h2 id={`${id}-title`} className="m-0 text-[18px] font-bold text-ws-ink">
            {title}
          </h2>
          <p id={`${id}-description`} className="m-0 text-sm text-ws-ink-2">
            {description}
          </p>
        </div>
        {children ? <div className="min-h-0 overflow-y-auto overscroll-contain">{children}</div> : null}
        {audited ? (
          <div className="flex flex-col gap-1.5">
            <label htmlFor={`${id}-reason`} className="text-sm font-semibold text-ws-ink">
              {`${audited.label} (required)`}
            </label>
            <Textarea
              id={`${id}-reason`}
              data-autofocus=""
              value={reason}
              onChange={(event) => setReason(event.target.value)}
              onBlur={() => setTouched(true)}
              onSubmit={submit}
              aria-invalid={error ? true : undefined}
              aria-describedby={`${id}-count`}
            />
            <div className="flex items-center justify-between gap-2 text-xs">
              <span className={cn(error ? 'text-ws-red-ink' : 'text-ws-ink-3')} role={error ? 'alert' : undefined}>
                {error}
              </span>
              <span id={`${id}-count`} className="text-ws-ink-3">{`${count} of ${minLength}`}</span>
            </div>
          </div>
        ) : null}
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end max-tablet:[&>button]:w-full max-tablet:[&>button]:min-h-12">
          <Button ref={cancel} type="button" variant="secondary" onClick={() => onOpenChange(false)} disabled={loading}>
            {cancelLabel}
          </Button>
          <Button id={confirmButtonId} type="submit" variant={variant === 'destructive' ? 'danger' : 'primary'} busy={loading} disabled={blocked}>
            {confirmLabel}
          </Button>
        </div>
      </form>
    </div>,
    document.body,
  )
}
