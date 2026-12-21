import { cloneElement, isValidElement, useEffect, useId, useRef, type KeyboardEvent, type ReactElement, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { useAnchoredPopover, type AnchoredOptions } from './anchored-popover'

// This popover draws its own bottom sheet on phones (SHEET below), including phones in "Desktop site" mode.
const PHONE_SHEET: AnchoredOptions = { phoneSheet: true }
import { usePhoneLayout } from '@/lib/phone-view'
import { cn } from '@/lib/utils'

export interface PopoverProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  /** The control that opens the popover. Popover adds aria-expanded, aria-haspopup and aria-controls to it. */
  trigger: ReactElement<TriggerAttrs>
  /** Classes for the wrapper around the trigger, e.g. `contents` so the trigger joins its parent's flex row. */
  anchorClassName?: string
  /** Accessible name of the panel. */
  label: string
  /** Title row text. Defaults to the label; pass null for no title row. */
  title?: ReactNode | null
  /** Optional control at the right of the title row, such as Reset. */
  titleAction?: ReactNode
  /** menu: role="menu" with role="menuitem" children, arrow keys move. panel: role="dialog" with fields. */
  kind?: 'menu' | 'panel'
  /** 300 to 640 px. */
  width?: number
  /** Panels with fields become a bottom sheet on phones; menus dock above the tab bar. */
  sheet?: boolean
  /** Sticky footer, usually a full-width Done button. */
  footer?: ReactNode
  /** Extra classes for the panel, last, so a caller can change its size. */
  className?: string
  /** Classes for the flexible content area, useful when only the menu items should scroll. */
  contentClassName?: string
  children: ReactNode
}

interface TriggerAttrs {
  'aria-expanded'?: boolean
  'aria-haspopup'?: 'menu' | 'dialog' | 'listbox'
  'aria-controls'?: string
}

export const MIN_WIDTH = 300
export const MAX_WIDTH = 640

const DOCK =
  'max-tablet:left-2 max-tablet:right-2 max-tablet:bottom-[72px] max-tablet:top-auto max-tablet:w-auto max-tablet:max-h-[78%]'
// Applied by the shared phone check, not a width media query: in "Desktop site" mode the viewport is desktop-wide.
const SHEET =
  'left-0 right-0 bottom-0 top-auto w-auto max-w-none max-h-[92%] rounded-b-none rounded-t-[20px] pb-[calc(16px+env(safe-area-inset-bottom))]'

const MENU_ITEMS = '[role="menuitem"]:not([disabled]), [role="menuitemradio"]:not([disabled])'

function firstFocusable(root: HTMLElement): HTMLElement | null {
  return root.querySelector<HTMLElement>(`${MENU_ITEMS}, button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex="0"]`)
}

/**
 * A panel anchored to a control: menus, pickers, the filter builder, the column chooser.
 * Controlled: the parent owns open. It closes on Escape and on an outside pointer press,
 * and focus returns to the trigger. It never opens on hover. Menus move with arrow keys,
 * Home and End. On phones it docks above the tab bar, or rises as a sheet when it holds fields.
 */
export function Popover({ open, onOpenChange, trigger, anchorClassName, label, title, titleAction, kind = 'panel', width = 320, sheet = false, footer, className, contentClassName, children }: PopoverProps) {
  const id = useId()
  const anchor = useRef<HTMLSpanElement>(null)
  const panel = useRef<HTMLDivElement | null>(null)
  const place = useAnchoredPopover<HTMLDivElement>(anchor, open, PHONE_SHEET)
  const phoneSheet = usePhoneLayout() && sheet

  useEffect(() => {
    if (!open) return
    const onPointerDown = (event: PointerEvent) => {
      if (event.target instanceof Node && (anchor.current?.contains(event.target) || panel.current?.contains(event.target))) return
      onOpenChange(false)
    }
    document.addEventListener('pointerdown', onPointerDown)
    return () => document.removeEventListener('pointerdown', onPointerDown)
  }, [open, onOpenChange])

  useEffect(() => {
    if (open && panel.current) firstFocusable(panel.current)?.focus()
  }, [open])

  const dismiss = () => {
    onOpenChange(false)
    const control = anchor.current?.firstElementChild
    if (control instanceof HTMLElement) control.focus()
  }

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key === 'Escape') {
      event.stopPropagation()
      dismiss()
      return
    }
    if (kind !== 'menu' || !panel.current) return
    const items = Array.from(panel.current.querySelectorAll<HTMLElement>(MENU_ITEMS))
    const at = items.indexOf(document.activeElement as HTMLElement)
    const next = { ArrowDown: at + 1, ArrowUp: at - 1, Home: 0, End: items.length - 1 }[event.key]
    if (next === undefined || items.length === 0) return
    event.preventDefault()
    items[(next + items.length) % items.length]?.focus()
  }

  const control = isValidElement(trigger)
    ? cloneElement(trigger, {
        'aria-expanded': open,
        // A trigger may name its own popup role (a listbox); otherwise the kind decides.
        'aria-haspopup': trigger.props['aria-haspopup'] ?? (kind === 'menu' ? 'menu' : 'dialog'),
        'aria-controls': open ? id : undefined,
      })
    : trigger

  return (
    <span ref={anchor} className={cn('relative inline-flex', anchorClassName)}>
      {control}
      {open
        ? createPortal(
            <div
              ref={(element) => {
                panel.current = element
                place(element)
              }}
              id={id}
              role={kind === 'menu' ? 'menu' : 'dialog'}
              aria-label={label}
              onKeyDown={onKeyDown}
              style={{ width: Math.max(MIN_WIDTH, Math.min(width, MAX_WIDTH)) }}
              className={cn(
                'fixed z-[75] box-border flex flex-col overflow-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden rounded-[12px] border border-ws-line bg-ws-paper shadow-[0_18px_48px_var(--ws-shade-3)] animate-[ws-in_140ms_ease-out] motion-reduce:animate-none',
                kind === 'menu' ? 'gap-0.5 p-2.5' : 'gap-2.5 p-3.5',
                phoneSheet ? SHEET : sheet ? '' : DOCK,
                className,
              )}
            >
              {phoneSheet ? <span aria-hidden="true" className="h-[5px] w-10 shrink-0 self-center rounded-full bg-ws-line-strong" /> : null}
              {title === null ? null : (
                <div className="flex items-center gap-2 px-1 pb-1">
                  <strong className="flex-1 text-[15px] font-bold text-ws-ink">{title ?? label}</strong>
                  {titleAction}
                </div>
              )}
              <div className={cn('flex min-h-0 flex-col gap-0.5', contentClassName)}>{children}</div>
              {footer ? <div className={cn('mt-1 flex flex-col gap-2', phoneSheet && 'sticky z-[1] bg-ws-paper pb-4')}>{footer}</div> : null}
            </div>,
            document.body,
          )
        : null}
    </span>
  )
}
