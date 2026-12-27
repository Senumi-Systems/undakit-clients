import { useEffect, useRef } from 'react'
import { createPortal } from 'react-dom'
import { AlertTriangle } from 'lucide-react'
import './confirm-dialog.css'

type ConfirmDialogProps = {
  open: boolean
  title: string
  description: string
  confirmLabel?: string
  cancelLabel?: string
  onCancel: () => void
  onConfirm: () => void
}

export default function ConfirmDialog({ open, title, description, confirmLabel = 'Delete', cancelLabel = 'Keep it', onCancel, onConfirm }: ConfirmDialogProps) {
  const cancelRef = useRef<HTMLButtonElement>(null)
  const confirmRef = useRef<HTMLButtonElement>(null)
  const previousFocus = useRef<HTMLElement | null>(null)

  useEffect(() => {
    if (!open) return
    previousFocus.current = document.activeElement instanceof HTMLElement ? document.activeElement : null
    cancelRef.current?.focus()
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault()
        onCancel()
      }
      if (event.key === 'Tab') {
        event.preventDefault()
        if (event.shiftKey) confirmRef.current?.focus()
        else cancelRef.current?.focus()
      }
    }
    document.addEventListener('keydown', onKeyDown)
    return () => {
      document.removeEventListener('keydown', onKeyDown)
      previousFocus.current?.focus()
    }
  }, [open, onCancel])

  if (!open) return null
  return createPortal(<div className="confirm-overlay" onMouseDown={(event) => { if (event.target === event.currentTarget) onCancel() }}>
    <section className="confirm-dialog" role="alertdialog" aria-modal="true" aria-labelledby="confirm-dialog-title" aria-describedby="confirm-dialog-description">
      <div className="confirm-dialog-icon" aria-hidden="true"><AlertTriangle size={19}/></div>
      <div className="confirm-dialog-copy">
        <h2 id="confirm-dialog-title">{title}</h2>
        <p id="confirm-dialog-description">{description}</p>
      </div>
      <div className="confirm-dialog-actions">
        <button type="button" className="confirm-dialog-cancel" ref={cancelRef} onClick={onCancel}>{cancelLabel}</button>
        <button type="button" className="confirm-dialog-confirm" ref={confirmRef} onClick={onConfirm}>{confirmLabel}</button>
      </div>
    </section>
  </div>, document.body)
}
