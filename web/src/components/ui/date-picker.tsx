import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react'
import { createPortal } from 'react-dom'
import { addDays, addMonths, endOfMonth, endOfWeek, format, isSameDay, isSameMonth, isValid, parse, startOfMonth, startOfWeek, subMonths } from 'date-fns'
import { ChevronLeft, ChevronRight, X } from 'lucide-react'
import { cn } from '@/lib/utils'
import { useAnchoredPopover } from './anchored-popover'
import { Chip } from './chip'
import { DesignIcon } from './design-icon'
import { FieldContext, useFieldContext } from './field-context'
import { IconButton } from './icon-button'
import { Input } from './input'
import { DATE_FORMAT, DATETIME_FORMAT, parseDateValue, type DateMode } from './date-value'

export interface DatePreset {
  label: string
  day: () => Date
}

export interface DatePickerProps {
  id: string
  /** Accessible name when the picker is not inside a Field. */
  label: string
  /** Stored value: yyyy-MM-dd, or yyyy-MM-ddTHH:mm in datetime mode. */
  value: string
  mode: DateMode
  onChange: (value: string) => void
  disabled?: boolean
  readOnly?: boolean
  /** Table cells: a shorter field. */
  compact?: boolean
  /** Open as soon as the picker appears (editing a grid cell). */
  defaultOpen?: boolean
  /** Called when the calendar opens or closes by the person's action. */
  onOpenChange?: (open: boolean) => void
  /** Quick picks above the grid. Defaults: Today, Tomorrow, End of month, In 2 weeks. */
  presets?: DatePreset[]
}

const WEEKDAYS = ['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su']
const WEEK = { weekStartsOn: 1 as const }

function defaultPresets(): DatePreset[] {
  return [
    { label: 'Today', day: () => new Date() },
    { label: 'Tomorrow', day: () => addDays(new Date(), 1) },
    { label: 'End of month', day: () => endOfMonth(new Date()) },
    { label: 'In 2 weeks', day: () => addDays(new Date(), 14) },
  ]
}

// Dates in words ("Mon 30 Nov 2026"); a time follows in datetime mode.
function displayText(date: Date, mode: DateMode): string {
  return format(date, mode === 'datetime' ? 'EEE d MMM yyyy, HH:mm' : 'EEE d MMM yyyy')
}

// Typed entry: dd/mm/yyyy, which always works beside the grid.
function parseTyped(text: string): Date | null {
  if (!/^\d{2}\/\d{2}\/\d{4}$/.test(text.trim())) return null
  const parsed = parse(text.trim(), 'dd/MM/yyyy', new Date())
  return isValid(parsed) ? parsed : null
}

// A date field that opens a month calendar. The field is a button that says the
// date in words; the popover has presets, a typed entry, a grid and, for datetime
// fields, a 24-hour time. Arrow keys move a day (Up and Down a week), Page Up and
// Page Down a month, Enter picks, Escape closes and returns focus to the field.
export function DatePicker({ id, label, value, mode, onChange, disabled = false, readOnly = false, compact = false, defaultOpen = false, onOpenChange, presets }: DatePickerProps) {
  const field = useFieldContext()
  const selected = useMemo(() => parseDateValue(value, mode), [value, mode])
  const [open, setOpen] = useState(defaultOpen)
  const [cursor, setCursor] = useState<Date>(() => selected ?? new Date())
  const [typed, setTyped] = useState('')
  const [keyboardMove, setKeyboardMove] = useState(false)
  const wrapperRef = useRef<HTMLDivElement>(null)
  const popoverRef = useRef<HTMLDivElement | null>(null)
  const buttonRef = useRef<HTMLButtonElement>(null)
  const setPopover = useAnchoredPopover<HTMLDivElement>(buttonRef, open)
  const cellRefs = useRef(new Map<string, HTMLButtonElement>())
  const valueId = `${id}-value`
  const quickPicks = presets ?? defaultPresets()

  const changeOpen = (next: boolean) => {
    if (next) setCursor(selected ?? new Date())
    setOpen(next)
    onOpenChange?.(next)
  }

  useEffect(() => {
    if (!open) return
    const closeOnOutside = (event: MouseEvent) => {
      const target = event.target as Node
      if (wrapperRef.current?.contains(target) || popoverRef.current?.contains(target)) return
      setOpen(false)
      onOpenChange?.(false)
    }
    document.addEventListener('mousedown', closeOnOutside)
    return () => document.removeEventListener('mousedown', closeOnOutside)
  }, [open, onOpenChange])

  // Focus follows the keyboard cursor when it moves; a click does not move focus.
  useEffect(() => {
    if (!open || !keyboardMove) return
    cellRefs.current.get(format(cursor, DATE_FORMAT))?.focus()
  }, [cursor, open, keyboardMove])

  const commit = (day: Date) => {
    const next = new Date(day)
    if (mode === 'datetime' && selected) next.setHours(selected.getHours(), selected.getMinutes(), 0, 0)
    onChange(format(next, mode === 'datetime' ? DATETIME_FORMAT : DATE_FORMAT))
    setCursor(day)
  }

  const pick = (day: Date) => {
    commit(day)
    if (mode === 'date') {
      setKeyboardMove(false)
      changeOpen(false)
      buttonRef.current?.focus()
    }
  }

  const updateTime = (time: string) => {
    if (!selected || !time) return
    const [hours, minutes] = time.split(':').map(Number)
    const next = new Date(selected)
    next.setHours(hours, minutes, 0, 0)
    onChange(format(next, DATETIME_FORMAT))
  }

  const moveCursor = (next: Date) => {
    setKeyboardMove(true)
    setCursor(next)
  }

  const onGridKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const moves: Record<string, (day: Date) => Date> = {
      ArrowLeft: (day) => addDays(day, -1),
      ArrowRight: (day) => addDays(day, 1),
      ArrowUp: (day) => addDays(day, -7),
      ArrowDown: (day) => addDays(day, 7),
      PageUp: (day) => subMonths(day, 1),
      PageDown: (day) => addMonths(day, 1),
    }
    const move = moves[event.key]
    if (!move) return
    event.preventDefault()
    moveCursor(move(cursor))
  }

  const onPopoverKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key !== 'Escape') return
    event.preventDefault()
    setKeyboardMove(false)
    changeOpen(false)
    buttonRef.current?.focus()
  }

  const days = useMemo(() => {
    const result: Date[] = []
    for (let day = startOfWeek(startOfMonth(cursor), WEEK); day <= endOfWeek(endOfMonth(cursor), WEEK); day = addDays(day, 1)) result.push(day)
    return result
  }, [cursor])
  const weeks = useMemo(() => Array.from({ length: days.length / 7 }, (_, index) => days.slice(index * 7, index * 7 + 7)), [days])
  const today = new Date()
  const isDisabled = disabled || readOnly
  const invalid = Boolean(field?.invalid)

  return (
    <div ref={wrapperRef} className="relative min-w-0">
      <div className="flex items-center gap-2">
        <button
          ref={buttonRef}
          id={id}
          type="button"
          aria-haspopup="dialog"
          aria-expanded={open}
          aria-labelledby={field ? `${field.id}-label ${valueId}` : undefined}
          aria-label={field ? undefined : label}
          disabled={isDisabled}
          onClick={() => changeOpen(!open)}
          className={cn(
            'flex min-w-0 flex-1 items-center gap-2 rounded-[8px] border-[1.5px] bg-ws-paper px-2.5 text-left text-sm text-ws-ink outline-none transition-[border-color,box-shadow] duration-[120ms] focus-visible:border-ws-accent focus-visible:shadow-[0_0_0_3px_color-mix(in_srgb,var(--ws-accent)_25%,transparent)] focus-visible:outline-none disabled:cursor-not-allowed disabled:bg-ws-surface-2 disabled:text-ws-ink-3 touch:min-h-11',
            compact ? 'h-8' : 'h-9',
            invalid ? 'border-ws-red' : 'border-ws-line-control',
          )}
        >
          <DesignIcon name="cal" size={16} className="shrink-0 text-ws-ink-3" />
          <span id={valueId} className={cn('min-w-0 flex-1 truncate', !selected && 'text-ws-ink-3')}>
            {selected ? displayText(selected, mode) : 'Pick a date'}
          </span>
        </button>
        {selected && !isDisabled && (
          <IconButton label={`Clear ${label}`} icon={<X size={14} aria-hidden="true" />} iconSize={14} onClick={() => onChange('')} />
        )}
      </div>

      {open && createPortal(
        <>
          <div aria-hidden="true" className="fixed inset-0 z-[59] hidden bg-[rgb(15_15_18/0.38)] max-[760px]:block" />
          <div
            ref={(element) => {
              popoverRef.current = element
              setPopover(element)
            }}
            role="dialog"
            aria-label="Choose a date"
            onKeyDown={onPopoverKeyDown}
            className="ws-pop fixed z-[75] flex w-80 max-w-[calc(100vw-16px)] flex-col gap-2.5 rounded-ws-card border border-ws-line bg-ws-paper p-3 shadow-[0_18px_48px_var(--ws-shade-3)] max-[760px]:inset-x-0 max-[760px]:bottom-0 max-[760px]:top-auto max-[760px]:w-full max-[760px]:max-w-none max-[760px]:rounded-[20px_20px_0_0] max-[760px]:pb-[calc(16px+env(safe-area-inset-bottom))]"
          >
            <FieldContext.Provider value={null}>
              <div className="flex flex-wrap gap-1.5">
                {quickPicks.map((preset) => {
                  const day = preset.day()
                  return (
                    <Chip key={preset.label} size="sm" pressed={Boolean(selected && isSameDay(day, selected))} onClick={() => pick(day)}>
                      {preset.label}
                    </Chip>
                  )
                })}
              </div>
              <Input
                aria-label="Type a date"
                placeholder="dd/mm/yyyy"
                value={typed}
                onChange={(event) => {
                  setTyped(event.target.value)
                  const parsed = parseTyped(event.target.value)
                  if (parsed) commit(parsed)
                }}
                onKeyDown={(event) => {
                  if (event.key !== 'Enter') return
                  event.preventDefault()
                  const parsed = parseTyped(typed)
                  if (parsed) pick(parsed)
                }}
              />
              <div className="flex items-center gap-2">
                <strong className="flex-1 text-sm font-bold">{format(cursor, 'MMMM yyyy')}</strong>
                <div className="flex shrink-0 items-center gap-1">
                  <IconButton label="Previous month" icon={<ChevronLeft size={16} aria-hidden="true" />} iconSize={16} onClick={() => moveCursor(subMonths(cursor, 1))} />
                  <IconButton label="Next month" icon={<ChevronRight size={16} aria-hidden="true" />} iconSize={16} onClick={() => moveCursor(addMonths(cursor, 1))} />
                </div>
              </div>
              <div role="grid" aria-label={format(cursor, 'MMMM yyyy')} onKeyDown={onGridKeyDown} className="flex flex-col gap-0.5">
                <div role="row" className="grid grid-cols-7 gap-0.5" aria-hidden="true">
                  {WEEKDAYS.map((day) => <span key={day} className="py-1 text-center text-xs font-semibold text-ws-ink-3">{day}</span>)}
                </div>
                {weeks.map((week) => (
                  <div key={format(week[0], DATE_FORMAT)} role="row" className="grid grid-cols-7 gap-0.5">
                    {week.map((day) => {
                      const key = format(day, DATE_FORMAT)
                      // Days outside the shown month are blank: no number, not focusable.
                      if (!isSameMonth(day, cursor)) return <div key={key} role="gridcell" className="h-9" />
                      const isSelected = Boolean(selected && isSameDay(day, selected))
                      const isToday = isSameDay(day, today)
                      return (
                        <div key={key} role="gridcell" className="contents">
                          <button
                            ref={(element) => {
                              if (element) cellRefs.current.set(key, element)
                              else cellRefs.current.delete(key)
                            }}
                            type="button"
                            aria-pressed={isSelected}
                            aria-label={`${format(day, 'd MMMM yyyy')}${isToday ? ', today' : ''}`}
                            tabIndex={isSameDay(day, cursor) ? 0 : -1}
                            onClick={() => pick(day)}
                            className={cn(
                              'h-9 rounded-lg text-[13px] text-ws-ink transition-colors duration-[120ms] hover:bg-ws-surface-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ws-ink',
                              isSelected && 'bg-ws-ink font-bold text-ws-paper hover:bg-ws-ink',
                              !isSelected && isToday && 'font-bold shadow-[inset_0_0_0_1.5px_var(--ws-accent)]',
                            )}
                          >
                            {format(day, 'd')}
                          </button>
                        </div>
                      )
                    })}
                  </div>
                ))}
              </div>
              {mode === 'datetime' && (
                <label className="flex flex-col gap-1 border-t border-ws-line pt-2.5 text-xs font-semibold text-ws-ink-3">
                  Time
                  <Input type="time" value={selected ? format(selected, 'HH:mm') : ''} onChange={(event) => updateTime(event.target.value)} />
                </label>
              )}
              <p className="text-xs text-ws-ink-3">Arrow keys move a day; Page Up and Down move a month. You can also type a date like 30/11/2026.</p>
            </FieldContext.Provider>
          </div>
        </>,
        document.body,
      )}
    </div>
  )
}
