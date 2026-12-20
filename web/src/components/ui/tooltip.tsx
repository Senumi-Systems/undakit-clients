import { cloneElement, isValidElement, useEffect, useId, useRef, useState, type KeyboardEvent, type ReactElement, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { useAnchoredPopover, type AnchoredOptions } from './anchored-popover'
import { Kbd } from './kbd'

export interface TooltipProps {
  /** Two to five words, no full stop. Becomes the bubble text. */
  label: ReactNode
  /** Optional shortcut shown as an inverse Kbd after the text. */
  shortcut?: string[] | string
  /** Never shown for disabled controls. */
  disabled?: boolean
  /** One focusable element. The tooltip adds aria-describedby to it. */
  children: ReactElement<{ 'aria-describedby'?: string }>
}

export const HOVER_DELAY_MS = 400
const ABOVE: AnchoredOptions = { above: true, center: true, gap: 8 }

// Whether the last input was a key press. Focus that follows a pointer press (a click that moves focus into a panel)
// does not open a tooltip; focus from the keyboard does. Listeners run for the whole page, before any focus.
let keyboardFocus = false
if (typeof document !== 'undefined') {
  document.addEventListener('keydown', () => { keyboardFocus = true }, true)
  document.addEventListener('pointerdown', () => { keyboardFocus = false }, true)
}

// Touch screens have no hover, so hover-only tooltips never open there. The control's
// own aria-label still names it.
function hoverAvailable(): boolean {
  return typeof window.matchMedia !== 'function' || !window.matchMedia('(hover: none)').matches
}

/**
 * Names an icon-only control or explains a short term. Hover opens it after 400 ms and
 * it closes at once; keyboard focus opens it immediately; Esc hides it. Sits above the
 * trigger, or below when there is no room. Drawn with the bubble tokens of the design book.
 */
export function Tooltip({ label, shortcut, disabled = false, children }: TooltipProps) {
  const id = useId()
  const anchor = useRef<HTMLSpanElement>(null)
  const timer = useRef<number | undefined>(undefined)
  const [open, setOpen] = useState(false)
  const bubble = useAnchoredPopover<HTMLSpanElement>(anchor, open && !disabled, ABOVE)

  useEffect(() => () => window.clearTimeout(timer.current), [])

  const hide = () => {
    window.clearTimeout(timer.current)
    setOpen(false)
  }
  const onEnter = () => {
    if (disabled || !hoverAvailable()) return
    window.clearTimeout(timer.current)
    timer.current = window.setTimeout(() => setOpen(true), HOVER_DELAY_MS)
  }
  const onFocus = () => {
    if (!disabled && keyboardFocus) setOpen(true)
  }
  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key === 'Escape' && open) {
      event.stopPropagation()
      hide()
    }
  }

  const trigger = isValidElement(children)
    ? cloneElement(children, { 'aria-describedby': open && !disabled ? id : undefined })
    : children

  return (
    <span ref={anchor} className="relative inline-flex" onPointerEnter={onEnter} onPointerLeave={hide} onFocus={onFocus} onBlur={hide} onKeyDown={onKeyDown}>
      {trigger}
      {open && !disabled
        ? createPortal(
            <span
              ref={bubble}
              id={id}
              role="tooltip"
              className="pointer-events-none fixed z-[75] inline-flex items-center gap-2 max-w-[260px] rounded-[8px] bg-ws-ink px-2.5 py-1.5 text-xs font-semibold text-ws-paper animate-[ws-in_120ms_ease-out] motion-reduce:animate-none"
            >
              {label}
              {shortcut ? <Kbd keys={shortcut} inverse /> : null}
            </span>,
            document.body,
          )
        : null}
    </span>
  )
}
