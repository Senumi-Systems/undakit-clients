import { useEffect, useId, useRef, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { IconButton } from './icon-button'
import { cn } from '@/lib/utils'
import { X } from 'lucide-react'

export interface DrawerProps {
  open: boolean
  onClose: () => void
  /** right for details, left for navigation. */
  side?: 'right' | 'left'
  /** dialog for details (labelled by the title); nav for the phone menu. */
  kind?: 'dialog' | 'nav'
  /** Accessible name. Required for nav; dialogs use the title when no label is given. */
  label?: string
  /** Header text, usually the record name. Omit for a header-less nav. */
  title?: ReactNode
  /** Width in px, 320 to 480. Default 480 on the right, 320 on the left. Phones are full width. */
  width?: number
  /** Sticky footer actions. */
  footer?: ReactNode
  /** Phones: a sheet from the bottom, below the top 12% of the screen, with a grab handle, instead of full width. */
  bottomOnPhone?: boolean
  children: ReactNode
}

export const MIN_DRAWER = 320
export const MAX_DRAWER = 480

/**
 * A tall panel from the side for details you read without leaving the list, or the
 * navigation on phones. A scrim sits behind it; Esc and the scrim close it; focus moves
 * into it on open and returns to whatever opened it. Phones show it full width.
 */
export function Drawer({ open, onClose, side = 'right', kind = 'dialog', label, title, width, footer, bottomOnPhone = false, children }: DrawerProps) {
  const id = useId()
  const panel = useRef<HTMLElement | null>(null)
  // Keeps the latest onClose without re-running the focus effect when a parent re-renders.
  const close = useRef(onClose)
  useEffect(() => {
    close.current = onClose
  })

  useEffect(() => {
    if (!open) return
    const opener = document.activeElement
    panel.current?.querySelector<HTMLElement>('button, [href], input, [tabindex="0"]')?.focus()
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') close.current()
    }
    document.addEventListener('keydown', onKeyDown)
    return () => {
      document.removeEventListener('keydown', onKeyDown)
      if (opener instanceof HTMLElement && opener.isConnected) opener.focus()
    }
  }, [open])

  if (!open) return null
  const size = Math.max(MIN_DRAWER, Math.min(width ?? (side === 'left' ? MIN_DRAWER : MAX_DRAWER), MAX_DRAWER))
  const Tag = kind === 'nav' ? 'nav' : 'aside'
  const titleId = `${id}-title`
  const named = kind === 'nav' ? { 'aria-label': label } : { role: 'dialog', 'aria-modal': true, 'aria-label': label, 'aria-labelledby': label ? undefined : titleId }

  return createPortal(
    <>
      <div aria-hidden="true" onClick={onClose} className="fixed inset-0 z-[60] bg-[rgba(15,15,18,0.4)]" />
      <Tag
        {...named}
        ref={(element: HTMLElement | null) => {
          panel.current = element
        }}
        style={{ width: size }}
        className={cn(
          'fixed inset-y-0 z-[61] box-border flex max-w-full flex-col bg-ws-paper animate-[ws-drawer_200ms_cubic-bezier(.2,.8,.2,1)] motion-reduce:animate-none max-tablet:!w-full',
          side === 'right' ? 'right-0 shadow-[-18px_0_48px_var(--ws-shade-3)]' : 'left-0 shadow-[12px_0_40px_var(--ws-shade-3)]',
          bottomOnPhone && 'max-tablet:inset-x-0 max-tablet:top-[12%] max-tablet:bottom-0 max-tablet:rounded-t-ws-card max-tablet:border-t max-tablet:border-ws-line',
        )}
      >
        {bottomOnPhone ? <span aria-hidden="true" className="mx-auto mt-2 hidden h-1 w-10 shrink-0 rounded-full bg-ws-line-strong max-tablet:block" /> : null}
        {title !== undefined ? (
          <header className="flex items-center gap-3 border-b border-ws-line py-3 pr-4 pl-5">
            <h2 id={titleId} className="min-w-0 flex-1 truncate text-base font-bold text-ws-ink">
              {title}
            </h2>
            <IconButton label="Close" icon={<X />} onClick={onClose} />
          </header>
        ) : null}
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">{children}</div>
        {footer ? <footer className="sticky bottom-0 border-t border-ws-line bg-ws-paper px-5 py-3">{footer}</footer> : null}
      </Tag>
    </>,
    document.body,
  )
}
