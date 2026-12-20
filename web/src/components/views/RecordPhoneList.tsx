import { Fragment, useRef, type PointerEvent, type ReactNode } from 'react'
import { ChevronRight } from 'lucide-react'
import { Checkbox } from '@/components/ui/checkbox'
import { cn } from '@/lib/utils'

/** The columns a phone row shows: the title, the sub line (in order) and the one number on the right. */
export interface PhoneRowColumns {
  title: string
  sub: string[]
  value?: string
}

export interface RecordPhoneListProps {
  rows: Record<string, unknown>[]
  label: string
  columns: PhoneRowColumns
  displayValue: (row: Record<string, unknown>, column: string) => ReactNode
  /** The status pill for a row, or undefined when the row has none. */
  badgeOf: (row: Record<string, unknown>) => ReactNode
  selected: ReadonlySet<string>
  onOpen: (name: string) => void
  onToggle: (name: string, checked: boolean) => void
}

/** Long-press time that selects a row on touch. */
const LONG_PRESS_MS = 500

/**
 * The phone version of the record table: one row per record. Tap opens the record; the checkbox selects,
 * and a long press on the row selects too. Hidden at 761 px and up and in full-table mode.
 */
export function RecordPhoneList({ rows, label, columns, displayValue, badgeOf, selected, onOpen, onToggle }: RecordPhoneListProps) {
  return (
    <div role="list" className="flex flex-col overflow-hidden rounded-[14px] border border-ws-line bg-ws-paper @min-[761px]/ws:hidden [[data-phone-table]_&]:hidden" aria-label={label}>
      {rows.map((row, i) => {
        const name = String(row.name ?? i)
        const isSelected = selected.has(name)
        return (
          <PhoneRow
            key={name}
            name={name}
            title={String(row[columns.title] ?? name)}
            selected={isSelected}
            onToggle={onToggle}
            onOpen={onOpen}
          >
            <span className="flex-1 min-w-0">
              <span className="block truncate text-base font-semibold leading-[normal]">{displayValue(row, columns.title)}</span>
              <span className="block truncate text-sm leading-[normal] text-ws-ink-3">{columns.sub.map((column, index) => <Fragment key={column}>{index > 0 && ', '}{displayValue(row, column)}</Fragment>)}</span>
            </span>
            <span className="flex flex-col items-end gap-1">
              {/* TODO(design-data): the design tints owed amounts in the warning tone; Studio has no field tone rule yet, so values stay ink. */}
              {columns.value && <span className="text-[15px] font-semibold tabular-nums text-ws-ink">{displayValue(row, columns.value)}</span>}
              {badgeOf(row)}
            </span>
            <ChevronRight size={16} aria-hidden="true" className="shrink-0 text-ws-ink-3" />
          </PhoneRow>
        )
      })}
    </div>
  )
}

interface PhoneRowProps {
  name: string
  title: string
  selected: boolean
  onToggle: (name: string, checked: boolean) => void
  onOpen: (name: string) => void
  children: ReactNode
}

function PhoneRow({ name, title, selected, onToggle, onOpen, children }: PhoneRowProps) {
  const pressTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  // A long press selects; the click that follows the release must not also open the record.
  const longPressed = useRef(false)
  const cancelPress = () => {
    if (pressTimer.current) clearTimeout(pressTimer.current)
    pressTimer.current = null
  }
  const startPress = (event: PointerEvent<HTMLButtonElement>) => {
    if (event.pointerType === 'mouse') return
    longPressed.current = false
    cancelPress()
    pressTimer.current = setTimeout(() => {
      longPressed.current = true
      onToggle(name, !selected)
    }, LONG_PRESS_MS)
  }
  // The row's own padding opens the record too; only the checkbox is a separate target.
  const open = () => {
    if (longPressed.current) {
      longPressed.current = false
      return
    }
    onOpen(name)
  }
  return (
    <div
      role="listitem"
      onClick={(event) => { if (event.target === event.currentTarget) open() }}
      className={cn('flex items-center gap-2.5 min-h-[60px] border-b border-ws-line-faint py-2.5 pl-2.5 pr-3.5 leading-[normal]', selected && 'bg-ws-sel')}
    >
      <Checkbox
        aria-label={`Select ${title}`}
        checked={selected}
        onChange={(event) => onToggle(name, event.target.checked)}
        size="md"
      />
      <button
        type="button"
        onClick={open}
        onPointerDown={startPress}
        onPointerUp={cancelPress}
        onPointerLeave={cancelPress}
        onPointerCancel={cancelPress}
        onContextMenu={(event) => { if (pressTimer.current !== null || longPressed.current) event.preventDefault() }}
        className="flex flex-1 min-w-0 items-center gap-3 py-0.5 text-left"
      >
        {children}
      </button>
    </div>
  )
}
