import { useEffect, useMemo, useRef, useState, type DragEvent, type KeyboardEvent, type MouseEvent } from 'react'
import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { Button } from '@/components/ui/button'
import { DesignIcon } from '@/components/ui/design-icon'
import { SegmentedControl } from '@/components/ui/segmented'
import { toast } from '@/components/ui/toast'
import { fetchList, updateDocument } from '@/lib/api/resources'
import type { ServerFilter } from '@/lib/list-filters'
import { statusTone } from '@/lib/status-tone'
import { cn } from '@/lib/utils'
import type { Field, Workflow } from '@/types/undakit'
import {
  CALENDAR_MODES,
  CALENDAR_WEEKDAYS,
  addDays,
  calendarDays,
  calendarHours,
  calendarTitle,
  calendarToneClass,
  clockTime,
  dayDate,
  dayKey,
  dayLabel,
  eventTop,
  movePlace,
  placeLabel,
  placeOf,
  shiftAnchor,
  valueOf,
  type CalendarMode,
  type CalendarPlace,
} from './record-calendar'

type Row = Record<string, unknown>

export interface RecordCalendarProps {
  doctype: string
  workflow: Workflow
  /** The record's date field: the first Date or Datetime field. Events sit on its day. */
  dateField: Field
  /** The records a page supplies. They are laid out as given; use `list` to fetch the days on screen instead. */
  rows?: Row[]
  /** The list's filters and search. The calendar fetches the records whose date falls in the days on screen. */
  list?: CalendarListSource
  titleOf: (row: Row) => string
  canEdit: boolean
  onOpen: (name: string) => void
  /** Starts a new record on the place the person chose (a day, or a day and hour). */
  onCreate: (place: CalendarPlace) => void
  /** Called after a move or its undo, so the list reloads. */
  onChanged: () => void
}

export interface CalendarListSource {
  filters: ServerFilter[]
  search: string
}

/** The most records one calendar fetch asks the list API for. */
const CALENDAR_FETCH_LIMIT = 200

interface CalendarEvent {
  row: Row
  name: string
  title: string
  place: CalendarPlace
  tone: ReturnType<typeof statusTone>
}

const HOUR_ROW = 44
const MONTH_EVENTS = 2

// Alt with an arrow moves an event: a day with Left and Right, a week with Up and Down.
// Alt with Shift moves it an hour, for records with a time.
const MOVE_KEYS: Record<string, { days?: number; hours?: number }> = {
  ArrowLeft: { days: -1 },
  ArrowRight: { days: 1 },
  ArrowUp: { days: -7 },
  ArrowDown: { days: 7 },
}
const HOUR_KEYS: Record<string, { hours: number }> = {
  ArrowLeft: { hours: -1 },
  ArrowRight: { hours: 1 },
  ArrowUp: { hours: -1 },
  ArrowDown: { hours: 1 },
}

/**
 * The Calendar view: the records of one date field laid out by month, week or day. A record moves
 * to another day by drag or by Alt and an arrow key (Alt+Shift for an hour); each move saves the date
 * field through the record API and offers Undo. Double-click a day or slot, or use +, to start a record there.
 */
export function RecordCalendar({ doctype, workflow, dateField, rows, list, titleOf, canEdit, onOpen, onCreate, onChanged }: RecordCalendarProps) {
  const stateField = workflow.state_field || 'status'
  const fieldname = dateField.fieldname
  const fieldtype = dateField.fieldtype
  const [mode, setMode] = useState<CalendarMode>('month')
  const [anchor, setAnchor] = useState(() => dayKey(new Date()))
  const [dragName, setDragName] = useState<string | null>(null)
  const [overKey, setOverKey] = useState<string | null>(null)
  const focusAfterMove = useRef<string | null>(null)
  const containerRef = useRef<HTMLDivElement | null>(null)
  const today = dayKey(new Date())
  const days = calendarDays(anchor, mode)
  const title = calendarTitle(anchor, mode)
  const rangeFrom = days[0]
  const rangeTo = addDays(days[days.length - 1], 1)

  // The days on screen, with the list's filters and search. The previous range stays up until the new one lands.
  const rangeQuery = useQuery({
    queryKey: ['resource', doctype, 'calendar', fieldname, rangeFrom, rangeTo, JSON.stringify(list?.filters ?? []), list?.search ?? ''],
    queryFn: () => fetchList(doctype, {
      limit: CALENDAR_FETCH_LIMIT,
      filters: JSON.stringify([[fieldname, '>=', rangeFrom], [fieldname, '<', rangeTo], ...(list?.filters ?? [])]),
      search: list?.search || undefined,
    }),
    enabled: list !== undefined,
    placeholderData: keepPreviousData,
  })

  const loaded = useMemo<Row[]>(() => (list ? rangeQuery.data?.data ?? [] : rows ?? []), [list, rangeQuery.data, rows])
  const events = useMemo(() => loaded.flatMap((row): CalendarEvent[] => {
    const place = placeOf(row[fieldname], fieldtype)
    if (!place) return []
    return [{ row, name: String(row.name), title: titleOf(row), place, tone: statusTone(row[stateField], { workflow }) }]
  }), [loaded, fieldname, fieldtype, titleOf, stateField, workflow])

  const eventsByDay = useMemo(() => {
    const byDay = new Map<string, CalendarEvent[]>()
    for (const event of events) byDay.set(event.place.day, [...(byDay.get(event.place.day) ?? []), event])
    for (const list of byDay.values()) list.sort((a, b) => (a.place.hour ?? -1) - (b.place.hour ?? -1))
    return byDay
  }, [events])

  // Focus follows an event that a move has just carried to another day; the button remounts there.
  useEffect(() => {
    const name = focusAfterMove.current
    if (!name) return
    const element = Array.from(containerRef.current?.querySelectorAll<HTMLElement>('[data-cal-event]') ?? []).find((candidate) => candidate.dataset.calEvent === name)
    if (!element) return
    focusAfterMove.current = null
    element.focus()
  })

  const undoMove = async (name: string, previous: string, version: string) => {
    try {
      await updateDocument(doctype, name, { [fieldname]: previous, _version: version })
      onChanged()
      toast.show({ message: `${name} moved back.` })
    } catch (error) {
      toast.show({ message: error instanceof Error ? error.message : 'Could not undo the move.' })
    }
  }

  const saveMove = async (event: CalendarEvent, target: CalendarPlace) => {
    const previous = String(event.row[fieldname] ?? '')
    const next = valueOf(previous, fieldtype, target)
    if (next === previous) return
    try {
      const saved = await updateDocument(doctype, event.name, { [fieldname]: next, _version: String(event.row._version ?? '') })
      onChanged()
      const version = String(saved._version ?? '')
      toast.show({ message: `${event.title} moved to ${placeLabel(placeOf(next, fieldtype) ?? target)}.`, undo: () => void undoMove(event.name, previous, version) })
    } catch (error) {
      toast.show({ message: error instanceof Error ? error.message : 'Could not move this record.' })
    }
  }

  const onEventKey = (event: KeyboardEvent<HTMLButtonElement>, item: CalendarEvent) => {
    if (!canEdit || !event.altKey) return
    const change = event.shiftKey ? HOUR_KEYS[event.key] : MOVE_KEYS[event.key]
    if (!change) return
    event.preventDefault()
    if ('hours' in change && item.place.hour === null) {
      toast.show({ message: 'This record has a date only, so it moves by the day.' })
      return
    }
    focusAfterMove.current = item.name
    void saveMove(item, movePlace(item.place, change))
  }

  const onEventDragStart = (event: DragEvent<HTMLButtonElement>, item: CalendarEvent) => {
    try {
      event.dataTransfer.setData('text/plain', item.name)
    } catch {
      // Some browsers refuse custom drag data; the drag still works from state.
    }
    setDragName(item.name)
  }
  const dropOn = (target: CalendarPlace) => {
    const item = events.find((event) => event.name === dragName)
    setDragName(null)
    setOverKey(null)
    if (item) void saveMove(item, target)
  }
  const allowDrop = (event: DragEvent<HTMLElement>, key: string) => {
    if (!dragName) return
    event.preventDefault()
    if (overKey !== key) setOverKey(key)
  }

  const renderEvent = (item: CalendarEvent, compact: boolean) => {
    const timed = item.place.hour !== null
    const label = timed ? `${clockTime(item.place)} ${item.title}` : item.title
    const tone = calendarToneClass[item.tone]
    return (
      <button
        key={item.name}
        type="button"
        data-cal-event={item.name}
        draggable={canEdit}
        onDragStart={(event) => onEventDragStart(event, item)}
        onDragEnd={() => { setDragName(null); setOverKey(null) }}
        onKeyDown={(event) => onEventKey(event, item)}
        onClick={() => onOpen(item.name)}
        aria-label={`${String(item.row[stateField])}: ${item.title}, ${placeLabel(item.place)}`}
        title={canEdit ? `${label}. Drag, or Alt and an arrow key, to move it` : label}
        className={cn(
          'block w-full min-w-0 truncate rounded-md border-0 border-l-[3px] px-1.5 py-0.5 text-left text-xs leading-4 font-semibold text-ws-ink',
          tone.background,
          tone.bar,
          canEdit ? 'cursor-grab' : 'cursor-pointer',
          dragName === item.name && 'opacity-40',
          compact ? 'shrink-0' : 'h-full',
        )}
      >
        {label}
      </button>
    )
  }

  const openDay = (day: string) => {
    setAnchor(day)
    setMode('day')
  }

  const createAt = (event: MouseEvent<HTMLElement>, place: CalendarPlace) => {
    if ((event.target as Element).closest('[data-cal-event]')) return
    onCreate(place)
  }

  const renderMonth = () => (
    <div role="grid" aria-label={title} className="flex min-h-0 flex-1 flex-col @max-[760px]/ws:hidden">
      <div role="row" className="grid grid-cols-7 border-b border-ws-line">
        {CALENDAR_WEEKDAYS.map((weekday) => (
          <span key={weekday} role="columnheader" className="px-2 py-1.5 text-xs font-semibold text-ws-ink-3">{weekday}</span>
        ))}
      </div>
      <div className="grid min-h-0 flex-1 grid-cols-7 grid-rows-6">
        {days.map((day) => {
          const dayEvents = eventsByDay.get(day) ?? []
          const inMonth = dayDate(day).getMonth() === dayDate(anchor).getMonth()
          const over = overKey === day
          const isToday = day === today
          return (
            <div
              key={day}
              role="gridcell"
              onDragOver={(event) => allowDrop(event, day)}
              onDragLeave={() => { if (overKey === day) setOverKey(null) }}
              onDrop={(event) => { event.preventDefault(); dropOn({ day, hour: null, minute: 0 }) }}
              onDoubleClick={(event) => createAt(event, { day, hour: null, minute: 0 })}
              className={cn('flex min-w-0 flex-col gap-0.5 overflow-hidden border-b border-r border-ws-line-faint p-0.5', inMonth ? 'bg-ws-paper' : 'bg-ws-surface', over && 'bg-ws-sel')}
            >
              <div className="flex items-center">
                <button
                  type="button"
                  onClick={() => openDay(day)}
                  aria-label={dayLabel(day)}
                  className={cn('h-6 min-w-6 rounded-full px-1 text-xs font-bold', isToday ? 'bg-ws-accent text-ws-ink' : inMonth ? 'text-ws-ink' : 'text-ws-ink-3')}
                >
                  {dayDate(day).getDate()}
                </button>
                <span className="flex-1" />
                <button
                  type="button"
                  onClick={() => onCreate({ day, hour: null, minute: 0 })}
                  aria-label={`New on ${dayLabel(day)}`}
                  className="grid size-[22px] place-items-center rounded-md text-ws-ink-3 hover:bg-ws-surface-2 touch:size-11"
                >
                  <DesignIcon name="plus" size={12} />
                </button>
              </div>
              {dayEvents.slice(0, MONTH_EVENTS).map((item) => renderEvent(item, true))}
              {dayEvents.length > MONTH_EVENTS && (
                <button type="button" onClick={() => openDay(day)} className="px-1.5 text-left text-[11px] font-semibold text-ws-ink-3">
                  +{dayEvents.length - MONTH_EVENTS} more
                </button>
              )}
            </div>
          )
        })}
      </div>
    </div>
  )

  const renderAgenda = () => {
    const monthDays = days.filter((day) => dayDate(day).getMonth() === dayDate(anchor).getMonth() && (eventsByDay.get(day)?.length ?? 0) > 0)
    return (
      <ol aria-label={`${title}, as a list`} className="hidden min-h-0 flex-1 flex-col gap-3 overflow-y-auto px-3.5 py-2 @max-[760px]/ws:flex">
        {monthDays.map((day) => (
          <li key={day} className="flex gap-3">
            <span className={cn('flex w-11 shrink-0 flex-col text-center', day === today ? 'text-ws-info-ink' : 'text-ws-ink')}>
              <span className="text-[11px] font-semibold">{dayLabel(day).slice(0, 3)}</span>
              <span className="text-xl font-bold">{dayDate(day).getDate()}</span>
            </span>
            <span className="flex min-w-0 flex-1 flex-col gap-1">
              {(eventsByDay.get(day) ?? []).map((item) => renderEvent(item, true))}
            </span>
          </li>
        ))}
      </ol>
    )
  }

  const renderTime = () => {
    const timed = events.filter((item) => item.place.hour !== null && days.includes(item.place.day))
    const { first, last } = calendarHours(timed.map((item) => item.place.hour ?? 0))
    const hours = Array.from({ length: last - first }, (_, index) => first + index)
    const allDay = (day: string) => (eventsByDay.get(day) ?? []).filter((item) => item.place.hour === null)
    const columns = mode === 'day' ? '[--cal-cols:1]' : '[--cal-cols:7] @max-[760px]/ws:[--cal-cols:3]'
    const hideBeyondThree = (index: number) => (mode === 'week' && index >= 3 ? '@max-[760px]/ws:hidden' : '')
    const rowGrid = cn('grid [grid-template-columns:52px_repeat(var(--cal-cols),minmax(0,1fr))]', columns)
    return (
      <div className="min-h-0 flex-1 overflow-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        <div className={cn(rowGrid, 'sticky top-0 z-[2] border-b border-ws-line bg-ws-paper')}>
          <span />
          {days.map((day, index) => (
            <button key={day} type="button" onClick={() => openDay(day)} aria-label={dayLabel(day)} className={cn('px-2 py-1.5 text-left', day === today ? 'text-ws-info-ink' : 'text-ws-ink', hideBeyondThree(index))}>
              <span className="block text-[11px] font-semibold">{dayLabel(day).slice(0, 3)}</span>
              <span className="text-lg font-bold">{dayDate(day).getDate()}</span>
            </button>
          ))}
        </div>
        <div className={cn(rowGrid, 'border-b border-ws-line')}>
          <span className="px-1.5 py-1 text-[11px] text-ws-ink-3">All day</span>
          {days.map((day, index) => (
            <div
              key={day}
              onDragOver={(event) => allowDrop(event, `${day}:all`)}
              onDrop={(event) => { event.preventDefault(); dropOn({ day, hour: null, minute: 0 }) }}
              className={cn('flex min-h-7 flex-col gap-0.5 border-l border-ws-line-faint p-0.5', overKey === `${day}:all` && 'bg-ws-sel', hideBeyondThree(index))}
            >
              {allDay(day).map((item) => renderEvent(item, true))}
            </div>
          ))}
        </div>
        <div className={rowGrid}>
          <div>
            {hours.map((hour) => (
              <div key={hour} className="px-1.5 text-right text-[11px] text-ws-ink-3" style={{ height: HOUR_ROW, transform: 'translateY(-6px)' }}>
                {`${String(hour).padStart(2, '0')}:00`}
              </div>
            ))}
          </div>
          {days.map((day, index) => {
            const dayTimed = (eventsByDay.get(day) ?? []).filter((item) => item.place.hour !== null)
            const isToday = day === today
            const now = new Date()
            return (
              <div key={day} className={cn('relative border-l border-ws-line-faint', hideBeyondThree(index))}>
                {hours.map((hour) => {
                  const slotKey = `${day}:${hour}`
                  return (
                    <div
                      key={hour}
                      data-cal-slot={slotKey}
                      onDragOver={(event) => allowDrop(event, slotKey)}
                      onDrop={(event) => { event.preventDefault(); dropOn({ day, hour, minute: 0 }) }}
                      onDoubleClick={(event) => createAt(event, { day, hour, minute: 0 })}
                      className={cn('box-border border-b border-ws-line-faint', overKey === slotKey ? 'bg-ws-sel' : 'bg-transparent')}
                      style={{ height: HOUR_ROW }}
                    />
                  )
                })}
                {dayTimed.map((item) => (
                  <div key={item.name} className="absolute inset-x-[3px]" style={{ top: eventTop(item.place, first, HOUR_ROW), height: HOUR_ROW - 3 }}>
                    {renderEvent(item, false)}
                  </div>
                ))}
                {isToday && (
                  <div aria-hidden="true" className="absolute inset-x-0 h-0.5 bg-ws-red" style={{ top: eventTop({ day, hour: now.getHours(), minute: now.getMinutes() }, first, HOUR_ROW) }} />
                )}
              </div>
            )
          })}
        </div>
      </div>
    )
  }

  const step = (direction: 1 | -1) => setAnchor(shiftAnchor(anchor, mode, direction))

  return (
    <div ref={containerRef} className="flex h-[660px] min-h-0 flex-col overflow-hidden rounded-ws-card border border-ws-line bg-ws-paper @max-[760px]/ws:h-[calc(100dvh-220px)]">
      <div className="flex flex-wrap items-center gap-2 border-b border-ws-line px-3.5 py-3">
        <Button type="button" variant="secondary" size="sm" onClick={() => setAnchor(today)}>Today</Button>
        <div className="flex">
          <Button type="button" variant="ghost" size="icon-sm" aria-label={`Previous ${mode}`} onClick={() => step(-1)}>
            <DesignIcon name="chevronLeft" size={16} />
          </Button>
          <Button type="button" variant="ghost" size="icon-sm" aria-label={`Next ${mode}`} onClick={() => step(1)}>
            <span className="inline-grid rotate-180"><DesignIcon name="chevronLeft" size={16} /></span>
          </Button>
        </div>
        <h3 aria-live="polite" className="min-w-0 flex-[1_1_160px] truncate text-base font-bold">{title}</h3>
        <SegmentedControl label="Calendar view" options={CALENDAR_MODES.map((value) => ({ value, label: value[0].toUpperCase() + value.slice(1) }))} value={mode} onChange={setMode} />
      </div>
      {mode === 'month' ? (
        <>
          {renderAgenda()}
          {renderMonth()}
        </>
      ) : renderTime()}
      <p aria-live="polite" data-vh="">{dragName ? 'Drop on a day to move it.' : ''}</p>
    </div>
  )
}
