import type { ButtonHTMLAttributes, CSSProperties, ReactNode, Ref } from 'react'
import { cn } from '@/lib/utils'
import { Tooltip } from './tooltip'

export type IconButtonTone = 'default' | 'strong'

export interface IconButtonProps extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'children'> {
  ref?: Ref<HTMLButtonElement>
  /** Required. Becomes aria-label and the tooltip text: state the action and any count ("Notifications, 3 unread"). */
  label: string
  /** The icon, drawn at iconSize (16-20 px). */
  icon: ReactNode
  iconSize?: number
  /** default = ink-2, strong = ink. */
  tone?: IconButtonTone
  /** Red dot for unread. Never a number: pass the count in label. */
  badge?: boolean | number
  expanded?: boolean
  pressed?: boolean
}

// Square 32 px on desktop, 44 px on touch. Transparent; hover fill in 120 ms; press scale .97 in 100 ms.
const base =
  'relative inline-grid size-8 shrink-0 place-items-center rounded-lg border-0 bg-transparent p-0 hover:bg-ws-surface-2 active:scale-[0.97] motion-reduce:active:scale-100 touch:size-11 disabled:pointer-events-none disabled:opacity-45 [transition:background-color_120ms_cubic-bezier(.23,1,.32,1),transform_100ms_cubic-bezier(.23,1,.32,1)]'

const tones: Record<IconButtonTone, string> = {
  default: 'text-ws-ink-2',
  strong: 'text-ws-ink',
}

/**
 * A square button with only an icon, for frequent tools whose icon is well known (close, menu, bell, more).
 * label is required: it is the accessible name and the tooltip. Enter and Space press it (native button).
 */
export function IconButton({ className, label, icon, iconSize = 18, tone = 'default', badge, expanded, pressed, ref, ...props }: IconButtonProps) {
  if (import.meta.env.DEV && !label) {
    console.warn('IconButton: label is required (it is the accessible name).')
  }
  return (
    <Tooltip label={label}>
      <button
        ref={ref}
        type="button"
        aria-label={label}
        aria-expanded={expanded}
        aria-pressed={pressed}
        className={cn(base, tones[tone], className)}
        {...props}
      >
        <span aria-hidden="true" className="inline-flex [&_svg]:size-[var(--icon-size)]" style={{ '--icon-size': `${iconSize}px` } as CSSProperties}>
          {icon}
        </span>
        {badge ? <span aria-hidden="true" className="absolute right-[7px] top-[7px] size-2 rounded-full bg-ws-red ring-2 ring-ws-paper" /> : null}
      </button>
    </Tooltip>
  )
}
