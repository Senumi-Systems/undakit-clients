import { Kbd } from '@/components/ui/kbd'
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { Dialog as DialogPrimitive } from '@base-ui/react/dialog'
import { RefreshCw } from 'lucide-react'
import type {
  ButtonHTMLAttributes,
  MouseEvent,
  HTMLAttributes,
  LabelHTMLAttributes,
  ReactNode,
  Ref,
} from 'react'
import { cn } from '@/lib/utils'
import { DesignIcon } from './design-icon'
import { toast } from './toast'

export type BadgeTone = 'neutral' | 'info' | 'success' | 'warning' | 'danger'
type BadgeVariant = 'default' | 'secondary' | 'outline' | 'destructive' | 'ghost' | 'link'

// Five status tones from the workspace design. The dot uses currentColor.
const badgeTones: Record<BadgeTone, string> = {
  neutral: 'bg-ws-slate-tint text-ws-slate',
  info: 'bg-ws-info-tint text-ws-info-ink',
  success: 'bg-ws-success-tint text-ws-success-ink',
  warning: 'bg-ws-amber-tint text-ws-amber-ink',
  danger: 'bg-ws-red-tint text-ws-red-ink',
}

// Legacy variants map to a tone. Only destructive is a real status; the rest read as neutral.
const variantTone: Record<BadgeVariant, BadgeTone> = {
  default: 'neutral',
  secondary: 'neutral',
  outline: 'neutral',
  ghost: 'neutral',
  link: 'neutral',
  destructive: 'danger',
}

export function Badge({ className, variant = 'default', tone, dot, children, ...props }: HTMLAttributes<HTMLSpanElement> & { variant?: BadgeVariant; tone?: BadgeTone; dot?: boolean }) {
  // An explicit tone shows its dot unless dot={false}. Variant-only badges render a plain label.
  const showDot = dot ?? tone !== undefined
  return (
    <span className={cn('inline-flex items-center gap-1.5 h-[22px] px-2 rounded-full text-xs font-semibold whitespace-nowrap', badgeTones[tone ?? variantTone[variant]], className)} {...props}>
      {showDot && <span aria-hidden="true" className="size-1.5 shrink-0 rounded-full bg-current" />}
      {children}
    </span>
  )
}

export function Card({ className, size = 'default', ...props }: HTMLAttributes<HTMLDivElement> & { size?: 'default' | 'sm' }) {
  return <section data-size={size} className={cn('uk-card uk-card-default', size === 'sm' && 'uk-card-small', className)} {...props} />
}

export function CardHeader({ className, ...props }: HTMLAttributes<HTMLDivElement>) {
  return <div className={cn('uk-card-header', className)} {...props} />
}

export function CardContent({ className, ...props }: HTMLAttributes<HTMLDivElement>) {
  return <div className={cn('uk-card-body', className)} {...props} />
}

export function CardTitle({ className, ...props }: HTMLAttributes<HTMLHeadingElement>) {
  return <h3 className={cn('uk-card-title', className)} {...props} />
}

export function CardDescription({ className, ...props }: HTMLAttributes<HTMLParagraphElement>) {
  return <p className={cn('uk-text-meta', className)} {...props} />
}

export function CardAction({ className, ...props }: HTMLAttributes<HTMLDivElement>) {
  return <div className={cn('uk-card-badge', className)} {...props} />
}

export function CardFooter({ className, ...props }: HTMLAttributes<HTMLDivElement>) {
  return <div className={cn('uk-card-footer uk-flex uk-flex-right uk-flex-middle uk-grid-small', className)} {...props} />
}

export type ButtonVariant = 'primary' | 'secondary' | 'quiet' | 'danger-quiet' | 'danger'
type LegacyButtonVariant = 'default' | 'outline' | 'ghost' | 'destructive'
export type ButtonStatus = 'idle' | 'busy' | 'success'
type ButtonSize = 'sm' | 'md' | 'default' | 'icon' | 'icon-lg'

// Legacy names keep working: default = primary, outline = secondary, ghost = quiet, destructive = danger-quiet.
const legacyVariant: Record<LegacyButtonVariant, ButtonVariant> = {
  default: 'primary',
  outline: 'secondary',
  ghost: 'quiet',
  destructive: 'danger-quiet',
}

const buttonVariants: Record<ButtonVariant, string> = {
  primary: 'border-0 bg-ws-action text-ws-paper',
  secondary: 'border border-ws-line-2 bg-ws-paper text-ws-ink',
  quiet: 'border-0 bg-transparent text-ws-ink',
  'danger-quiet': 'border border-ws-line-2 bg-ws-paper text-ws-red',
  // Filled red is ONLY for the final confirm button inside a confirm dialog. Anywhere else use danger-quiet.
  danger: 'border-0 bg-ws-red text-ws-paper',
}

// Franken classes carry the base; the Tailwind utilities below set the exact design values.
const frankenVariants: Record<ButtonVariant, string> = {
  primary: 'uk-btn uk-btn-primary',
  secondary: 'uk-btn uk-btn-default',
  quiet: 'uk-btn uk-btn-ghost',
  'danger-quiet': 'uk-btn uk-btn-destructive',
  danger: 'uk-btn uk-btn-destructive',
}

// Heights: 32 px small, 36 px default, 44 px on touch. A block button is 48 px (phone main actions).
// Franken's uk-btn sets height 40 px in its components layer; Tailwind utilities sit in a later layer, so h-8 / h-9 win.
const buttonSizes: Record<ButtonSize, string> = {
  sm: 'uk-btn-sm h-8 min-h-8 px-2.5 text-[13px] touch:h-11 touch:min-h-11',
  md: 'h-9 min-h-9 px-3 text-sm touch:h-11 touch:min-h-11',
  default: 'h-9 min-h-9 px-3 text-sm touch:h-11 touch:min-h-11',
  icon: 'size-9 px-0 touch:size-11',
  'icon-lg': 'size-11 px-0 touch:size-11',
}

// Press: scale .97 in 100 ms; hover and focus colour changes in 120 ms. Reduced motion keeps the state change, without the scale.
const buttonMotion = 'active:scale-[0.97] motion-reduce:active:scale-100 [transition:filter_120ms_cubic-bezier(.23,1,.32,1),background-color_120ms_cubic-bezier(.23,1,.32,1),transform_100ms_cubic-bezier(.23,1,.32,1)]'

const SUCCESS_MS = 1200

// Shows the success state for SUCCESS_MS after a busy action completes, then returns to idle.
function useFlashedStatus(requested: ButtonStatus): ButtonStatus {
  // Mounting in the success state flashes too, so it starts true.
  const [flashing, setFlashing] = useState(requested === 'success')
  const [seen, setSeen] = useState(requested)
  if (requested !== seen) {
    setSeen(requested)
    setFlashing(requested === 'success')
  }
  useEffect(() => {
    if (!flashing) return
    const id = window.setTimeout(() => setFlashing(false), SUCCESS_MS)
    return () => window.clearTimeout(id)
  }, [flashing])
  if (requested === 'success' && !flashing) return 'idle'
  return requested
}

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  ref?: Ref<HTMLButtonElement>
  variant?: ButtonVariant | LegacyButtonVariant
  size?: ButtonSize
  /** Full width, 48 px: main actions in sheets, dialogs and the till on phones. */
  block?: boolean
  /** Shows a spinner in the action fill (not faded), keeps the width, sets aria-busy and aria-disabled, and ignores presses. Stays focusable. */
  busy?: boolean
  status?: ButtonStatus
  /** Leading icon, 16 px. Replaced by the spinner or check while busy or on success. */
  icon?: ReactNode
  /** Shortcut hint, shown on desktop only (hidden on touch). */
  kbd?: string
  busyLabel?: ReactNode
  successLabel?: ReactNode
  /** The button stays enabled. A press shows this reason (onRefused, or a toast) and does not run onClick. */
  refusedReason?: string
  onRefused?: (reason: string) => void
}

/**
 * Starts an action. Callers write the label: verb first, sentence case ("Save changes", "Change plan"),
 * saying what will happen, never "OK" or "Submit". Danger names the thing ("Delete view").
 * Icon-only buttons need aria-label.
 */
export function Button({ className, variant = 'primary', size = 'md', block = false, busy = false, status, icon, kbd, busyLabel, successLabel, refusedReason, onRefused, disabled, children, onClick, ref, ...props }: ButtonProps) {
  const requested: ButtonStatus = status ?? (busy ? 'busy' : 'idle')
  const current = useFlashedStatus(requested)
  const elementRef = useRef<HTMLButtonElement | null>(null)
  const idleWidth = useRef(0)

  // Busy keeps the idle width: remember it on every idle commit, then pin min-width while busy or on success.
  useLayoutEffect(() => {
    const element = elementRef.current
    if (!element) return
    if (current === 'idle') {
      element.style.minWidth = ''
      idleWidth.current = element.offsetWidth
    } else {
      element.style.minWidth = `${idleWidth.current}px`
    }
  })

  if (import.meta.env.DEV && !children && !props['aria-label']) {
    console.warn('Button: an icon-only button needs aria-label.')
  }

  const resolved = typeof variant === 'string' && variant in legacyVariant ? legacyVariant[variant as LegacyButtonVariant] : (variant as ButtonVariant)
  // Busy is the action fill from the design (#4A4A52 at full opacity, paper text), never a faded button. Quiet and danger keep their look.
  const busyFills = resolved === 'primary' || resolved === 'secondary'
  const busyFill = 'border-transparent bg-ws-action-busy text-ws-paper'
  const label = current === 'busy' ? (busyLabel ?? children) : current === 'success' ? (successLabel ?? children) : children
  const handleClick = (event: MouseEvent<HTMLButtonElement>) => {
    if (current === 'busy') {
      event.preventDefault()
      return
    }
    if (refusedReason) {
      event.preventDefault()
      if (onRefused) onRefused(refusedReason)
      else toast.show({ message: refusedReason })
      return
    }
    onClick?.(event)
  }
  const leading = current === 'busy'
    ? <RefreshCw aria-hidden="true" className="size-4 shrink-0 animate-spin motion-reduce:animate-none" />
    : current === 'success'
      ? <DesignIcon name="check" size={16} className="shrink-0" />
      : icon && <span aria-hidden="true" className="inline-flex shrink-0 [&_svg]:size-4">{icon}</span>

  return (
    <>
      <button
        ref={(element) => {
          elementRef.current = element
          if (typeof ref === 'function') ref(element)
          else if (ref) ref.current = element
        }}
        className={cn(
          'ws-btn inline-flex items-center justify-center gap-2 rounded-lg whitespace-nowrap no-underline font-semibold',
          'disabled:pointer-events-none disabled:opacity-45',
          frankenVariants[resolved],
          block ? 'w-full h-12 min-h-12 touch:h-12 touch:min-h-12' : buttonSizes[size],
          buttonMotion,
          busyFills && current === 'busy' ? busyFill : buttonVariants[resolved],
          className,
        )}
        aria-busy={current === 'busy' || undefined}
        aria-disabled={current === 'busy' || undefined}
        data-busy={current === 'busy' || undefined}
        disabled={disabled}
        onClick={handleClick}
        {...props}
      >
        {leading}
        {label}
        {kbd && (
          <Kbd keys={kbd} inverse={resolved === 'primary' || resolved === 'danger'} />
        )}
      </button>
      {/* Polite announcement of busy and success changes; outside the button so the button's name stays its visible label. */}
      <span role="status" aria-live="polite" className="sr-only">
        {current === 'busy' ? (busyLabel ?? children) : current === 'success' ? (successLabel ?? children) : null}
      </span>
    </>
  )
}

// Inside a <Field> it takes the id, aria-describedby and aria-invalid from the Field.
export { Textarea } from './textarea'

export { Input } from './input'

export { SelectField } from './select-field'

export function ColorField({ id, value, onChange, disabled = false }: { id: string; value: string; onChange: (value: string) => void; disabled?: boolean }) {
  const inputRef = useRef<HTMLInputElement>(null)
  return (
    <button
      type="button"
      className="group inline-flex h-9 w-12 shrink-0 items-center justify-center rounded-md border border-border bg-background p-1 transition-colors hover:bg-muted focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:pointer-events-none disabled:opacity-50"
      aria-label="Open brand color picker"
      disabled={disabled}
      onClick={() => inputRef.current?.click()}
    >
      <span className="h-full w-full rounded border border-black/20 shadow-inner" style={{ backgroundColor: value }} aria-hidden="true" />
      <input ref={inputRef} id={id} type="color" value={value} onChange={(event) => onChange(event.target.value)} className="sr-only" tabIndex={-1} aria-hidden="true" />
    </button>
  )
}

export { Switch } from './switch'

export function Label({ className, ...props }: LabelHTMLAttributes<HTMLLabelElement>) {
  return <label className={cn('uk-form-label', className)} {...props} />
}

export function FieldGroup({ className, ...props }: HTMLAttributes<HTMLDivElement>) {
  return <div className={cn('flex flex-col gap-6', className)} {...props} />
}

export function Field({ className, ...props }: HTMLAttributes<HTMLDivElement>) {
  return <div className={cn('flex flex-col gap-2', className)} {...props} />
}

export function FieldDescription({ className, ...props }: HTMLAttributes<HTMLParagraphElement>) {
  return <p className={cn('uk-text-meta', className)} {...props} />
}

export function FieldSeparator({ className, children, ...props }: HTMLAttributes<HTMLDivElement>) {
  return <div className={cn('uk-flex uk-flex-middle uk-grid-small uk-text-meta', className)} {...props}><span className="uk-flex-1 uk-border-bottom" />{children && <span>{children}</span>}<span className="uk-flex-1 uk-border-bottom" /></div>
}

export function ConfirmDialog({ open, onOpenChange, title, description, confirmLabel = 'Confirm', confirmVariant = 'default', onConfirm }: { open: boolean; onOpenChange: (open: boolean) => void; title: string; description: ReactNode; confirmLabel?: string; confirmVariant?: 'default' | 'destructive'; onConfirm: () => void | Promise<void> }) {
  return (
    <DialogPrimitive.Root open={open} onOpenChange={onOpenChange}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Backdrop className="fixed inset-0 z-50 bg-black/30 backdrop-blur-[1px]" />
        <DialogPrimitive.Popup className="fixed left-1/2 top-1/2 z-50 w-[calc(100%-2rem)] max-w-md -translate-x-1/2 -translate-y-1/2 rounded-xl border bg-background p-5 shadow-xl outline-none">
          <DialogPrimitive.Title className="text-lg font-semibold">{title}</DialogPrimitive.Title>
          <DialogPrimitive.Description className="mt-2 text-sm text-muted-foreground">{description}</DialogPrimitive.Description>
          <div className="mt-6 flex justify-end gap-2">
            <DialogPrimitive.Close render={<Button variant="secondary" />}>Cancel</DialogPrimitive.Close>
            <Button variant={confirmVariant === 'destructive' ? 'danger' : 'primary'} onClick={() => void onConfirm()}>{confirmLabel}</Button>
          </div>
        </DialogPrimitive.Popup>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  )
}
