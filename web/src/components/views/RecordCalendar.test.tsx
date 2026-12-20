// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import type { Field, Workflow } from '@/types/undakit'

const mocks = vi.hoisted(() => ({
  updateDocument: vi.fn(),
  fetchList: vi.fn(),
  toastShow: vi.fn(),
}))

// The fixtures sit in November 2026 and the calendar opens on the current month, so the clock is pinned there.
// Only Date is faked: waitFor and the component's own timers keep running.
vi.hoisted(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date(2026, 10, 17, 12, 0, 0))
})

vi.mock('@/lib/api/resources', () => ({ updateDocument: mocks.updateDocument, fetchList: mocks.fetchList }))
vi.mock('@/components/ui/toast', () => ({ toast: { show: mocks.toastShow } }))

import { RecordCalendar, type RecordCalendarProps } from './RecordCalendar'
import { addDays, calendarDays, dayKey } from './record-calendar'

const workflow: Workflow = {
  state_field: 'status',
  states: [
    { state: 'Draft', doc_status: 0, allow_edit: 'all', style: 'default' },
    { state: 'Paid', doc_status: 1, allow_edit: 'all', style: 'success' },
  ],
  transitions: [],
}

const dateOnly = { fieldname: 'due', fieldtype: 'Date', label: 'Due' } as Field
const dateTime = { fieldname: 'due', fieldtype: 'Datetime', label: 'Due' } as Field

const rows = [
  { name: 'R-1', status: 'Draft', due: '2026-11-16', _version: '1' },
  { name: 'R-2', status: 'Paid', due: '2026-11-16', _version: '2' },
  { name: 'R-3', status: 'Draft', due: '2026-11-18', _version: '3' },
]

function renderCalendar(overrides: Partial<RecordCalendarProps> = {}) {
  const props: RecordCalendarProps = {
    doctype: 'Sales',
    workflow,
    dateField: dateOnly,
    rows,
    titleOf: (row) => String(row.name),
    canEdit: true,
    onOpen: vi.fn(),
    onCreate: vi.fn(),
    onChanged: vi.fn(),
    ...overrides,
  }
  render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><RecordCalendar {...props} /></QueryClientProvider>)
  return props
}

// The month grid and the phone agenda both hold every event; CSS hides one of them, so queries stay in the grid.
const monthGrid = () => screen.getByRole('grid')
const eventButton = (name: string) => within(monthGrid()).getByRole('button', { name: new RegExp(`^Draft: ${name}|^Paid: ${name}`) })

beforeEach(() => {
  // The fixture dates are in November 2026. Keep this test deterministic as
  // the real calendar correctly opens on the current month.
  vi.setSystemTime(new Date('2026-11-16T12:00:00'))
  mocks.updateDocument.mockReset().mockResolvedValue({ name: 'R-1', _version: '9' })
  mocks.fetchList.mockReset().mockResolvedValue({ data: [], meta: { doctype: 'Sales', total: 0 } })
  mocks.toastShow.mockReset()
})
afterEach(() => cleanup())

describe('RecordCalendar layout', () => {
  it('shows the month heading, Today and the three layout segments', () => {
    renderCalendar()
    expect(screen.getByRole('button', { name: 'Today' })).toBeTruthy()
    expect(screen.getByRole('radio', { name: 'Month' }).getAttribute('aria-checked')).toBe('true')
    expect(screen.getByRole('radio', { name: 'Week' })).toBeTruthy()
    expect(screen.getByRole('radio', { name: 'Day' })).toBeTruthy()
    expect(screen.getByRole('heading').textContent).toMatch(/\d{4}$/)
  })

  it('lays each record out by its date field, coloured by status, with its status in the name', () => {
    renderCalendar()
    expect(eventButton('R-1').getAttribute('aria-label')).toBe('Draft: R-1, Mon 16 Nov')
    expect(within(monthGrid()).getByRole('button', { name: 'Paid: R-2, Mon 16 Nov' })).toBeTruthy()
  })

  it('switches to the week view with seven days and to the day view with one', () => {
    renderCalendar()
    fireEvent.click(screen.getByRole('radio', { name: 'Week' }))
    expect(screen.getByRole('heading').textContent).toMatch(/to /)
    expect(screen.getAllByRole('button', { name: /^(Mon|Tue|Wed|Thu|Fri|Sat|Sun) \d/ })).toHaveLength(7)
    fireEvent.click(screen.getByRole('radio', { name: 'Day' }))
    expect(screen.getByRole('heading').textContent).toMatch(/^(Mon|Tue|Wed|Thu|Fri|Sat|Sun) /)
  })

  it('writes 24-hour clock times on timed events', () => {
    renderCalendar({ dateField: dateTime, rows: [{ name: 'R-9', status: 'Draft', due: '2026-11-16T14:05:00', _version: '1' }] })
    expect(within(monthGrid()).getByRole('button', { name: 'Draft: R-9, Mon 16 Nov, 14:05' }).textContent).toBe('14:05 R-9')
  })

  it('shows a date-only event as its title alone, and puts the full label in the title attribute', () => {
    renderCalendar({ rows: [{ name: 'R-7', status: 'Paid', due: '2026-11-16', _version: '1' }] })
    const event = within(monthGrid()).getByRole('button', { name: 'Paid: R-7, Mon 16 Nov' })
    expect(event.textContent).toBe('R-7')
    expect(event.getAttribute('title')).toBe('R-7. Drag, or Alt and an arrow key, to move it')
  })

  it('gives a timed event the full 24-hour label as its title, and truncates it on one line', () => {
    renderCalendar({ dateField: dateTime, rows: [{ name: 'R-9', status: 'Draft', due: '2026-11-16T09:30:00', _version: '1' }] })
    const event = within(monthGrid()).getByRole('button', { name: 'Draft: R-9, Mon 16 Nov, 09:30' })
    expect(event.textContent).toBe('09:30 R-9')
    expect(event.getAttribute('title')).toBe('09:30 R-9. Drag, or Alt and an arrow key, to move it')
    expect(event.className).toMatch(/\btruncate\b/)
  })

  it('leaves the title attribute to the full label alone for a viewer, who cannot move it', () => {
    renderCalendar({ canEdit: false, rows: [{ name: 'R-7', status: 'Paid', due: '2026-11-16', _version: '1' }] })
    expect(within(monthGrid()).getByRole('button', { name: 'Paid: R-7, Mon 16 Nov' }).getAttribute('title')).toBe('R-7')
  })
})

describe('RecordCalendar create and open', () => {
  it('opens a record from its event', () => {
    const props = renderCalendar()
    fireEvent.click(eventButton('R-3'))
    expect(props.onOpen).toHaveBeenCalledWith('R-3')
  })

  it('starts a record on the day it is double-clicked, and on the + button', () => {
    const props = renderCalendar()
    const cell = within(monthGrid()).getByRole('button', { name: 'Thu 19 Nov' }).closest('[role="gridcell"]') as HTMLElement
    fireEvent.doubleClick(cell)
    expect(props.onCreate).toHaveBeenLastCalledWith({ day: '2026-11-19', hour: null, minute: 0 })
    fireEvent.click(within(monthGrid()).getByRole('button', { name: 'New on Thu 19 Nov' }))
    expect(props.onCreate).toHaveBeenLastCalledWith({ day: '2026-11-19', hour: null, minute: 0 })
  })

  it('does not start a record when an event inside the day is double-clicked', () => {
    const props = renderCalendar()
    fireEvent.doubleClick(eventButton('R-3'))
    expect(props.onCreate).not.toHaveBeenCalled()
  })

  it('starts a timed record on the slot that is double-clicked in the week view', () => {
    const props = renderCalendar({ dateField: dateTime, rows: [] })
    fireEvent.click(screen.getByRole('radio', { name: 'Week' }))
    const slots = Array.from(document.querySelectorAll<HTMLElement>('[data-cal-slot]'))
    const slot = slots.find((element) => element.dataset.calSlot?.endsWith(':9'))
    expect(slot).toBeTruthy()
    fireEvent.doubleClick(slot as HTMLElement)
    expect(props.onCreate).toHaveBeenCalledWith(expect.objectContaining({ hour: 9, minute: 0 }))
  })
})

describe('RecordCalendar moves', () => {
  it('moves a record a day with Alt and Right, saves the date, and offers Undo', async () => {
    renderCalendar()
    fireEvent.keyDown(eventButton('R-1'), { key: 'ArrowRight', altKey: true })
    await vi.waitFor(() => expect(mocks.updateDocument).toHaveBeenCalledWith('Sales', 'R-1', { due: '2026-11-17', _version: '1' }))
    const toast = mocks.toastShow.mock.calls[0][0] as { message: string; undo: () => void }
    expect(toast.message).toBe('R-1 moved to Tue 17 Nov.')
    expect(typeof toast.undo).toBe('function')
  })

  it('moves a week with Alt and Down', async () => {
    renderCalendar()
    fireEvent.keyDown(eventButton('R-3'), { key: 'ArrowDown', altKey: true })
    await vi.waitFor(() => expect(mocks.updateDocument).toHaveBeenCalledWith('Sales', 'R-3', { due: '2026-11-25', _version: '3' }))
  })

  it('moves a timed record an hour with Alt and Shift, keeping its date', async () => {
    renderCalendar({ dateField: dateTime, rows: [{ name: 'R-9', status: 'Draft', due: '2026-11-16T23:30:00', _version: '4' }] })
    fireEvent.keyDown(within(monthGrid()).getByRole('button', { name: /R-9/ }), { key: 'ArrowDown', altKey: true, shiftKey: true })
    await vi.waitFor(() => expect(mocks.updateDocument).toHaveBeenCalledWith('Sales', 'R-9', { due: '2026-11-17T00:30:00', _version: '4' }))
  })

  it('says a date-only record moves by the day when an hour is asked for, and saves nothing', () => {
    renderCalendar()
    fireEvent.keyDown(eventButton('R-1'), { key: 'ArrowDown', altKey: true, shiftKey: true })
    expect(mocks.updateDocument).not.toHaveBeenCalled()
    expect(mocks.toastShow).toHaveBeenCalledWith({ message: 'This record has a date only, so it moves by the day.' })
  })

  it('moves a record by drag to another day', async () => {
    renderCalendar()
    const dataTransfer = { setData: vi.fn(), effectAllowed: 'move', dropEffect: 'move' }
    fireEvent.dragStart(eventButton('R-3'), { dataTransfer })
    const target = within(monthGrid()).getByRole('button', { name: 'Fri 20 Nov' }).closest('[role="gridcell"]') as HTMLElement
    fireEvent.drop(target, { dataTransfer })
    await vi.waitFor(() => expect(mocks.updateDocument).toHaveBeenCalledWith('Sales', 'R-3', { due: '2026-11-20', _version: '3' }))
  })

  it('does not let a viewer move a record from the keyboard or by drag', () => {
    renderCalendar({ canEdit: false })
    fireEvent.keyDown(eventButton('R-1'), { key: 'ArrowRight', altKey: true })
    expect(mocks.updateDocument).not.toHaveBeenCalled()
    expect(eventButton('R-1').getAttribute('draggable')).toBe('false')
  })
})

describe('RecordCalendar phone agenda', () => {
  it('lists the month as an agenda of the days that have records', () => {
    renderCalendar()
    const agenda = screen.getByRole('list', { name: /as a list$/ })
    const days = within(agenda).getAllByRole('listitem')
    expect(days).toHaveLength(2)
    expect(days[0].textContent).toContain('R-1')
    expect(days[0].textContent).toContain('R-2')
    expect(dayKey(new Date())).toMatch(/^\d{4}-\d{2}-\d{2}$/)
  })
})

// The list source: the calendar asks the list API for the days on screen, not the page it was given.
function renderFromList(overrides: Partial<RecordCalendarProps> = {}) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  const props: RecordCalendarProps = {
    doctype: 'Sales',
    workflow,
    dateField: dateOnly,
    list: { filters: [['status', '=', 'Draft']], search: 'north' },
    titleOf: (row) => String(row.name),
    canEdit: true,
    onOpen: vi.fn(),
    onCreate: vi.fn(),
    onChanged: vi.fn(),
    ...overrides,
  }
  render(<QueryClientProvider client={client}><RecordCalendar {...props} /></QueryClientProvider>)
  return props
}

const today = '2026-11-16'
const monthDays = calendarDays(today, 'month')
const monthRange = [monthDays[0], addDays(monthDays[monthDays.length - 1], 1)]

describe('RecordCalendar list source', () => {
  it('fetches the month grid, leading and trailing days included, with the list filters and search', async () => {
    renderFromList()
    await waitFor(() => expect(mocks.fetchList).toHaveBeenCalled())
    const params = mocks.fetchList.mock.calls[0][1]
    expect(mocks.fetchList.mock.calls[0][0]).toBe('Sales')
    expect(JSON.parse(params.filters)).toEqual([
      ['due', '>=', monthRange[0]],
      ['due', '<', monthRange[1]],
      ['status', '=', 'Draft'],
    ])
    expect(params.search).toBe('north')
  })

  it('shows the records the list API returns for the days on screen', async () => {
    mocks.fetchList.mockResolvedValue({ data: [{ name: 'R-9', status: 'Draft', due: today, _version: '1' }], meta: { doctype: 'Sales', total: 1 } })
    renderFromList()
    await waitFor(() => expect(eventByName('R-9')).toBeTruthy())
  })

  it('fetches the new range when the calendar moves, and keeps the previous events up while it loads', async () => {
    // The first of next month is a trailing day of this grid and a leading day of the next, so R-1 shows on both.
    const firstOfNext = dayKey(new Date(new Date().getFullYear(), new Date().getMonth() + 1, 1))
    mocks.fetchList.mockResolvedValueOnce({ data: [{ name: 'R-1', status: 'Draft', due: firstOfNext, _version: '1' }], meta: { doctype: 'Sales', total: 1 } })
    renderFromList()
    await waitFor(() => expect(eventByName('R-1')).toBeTruthy())
    let finish: (value: unknown) => void = () => {}
    mocks.fetchList.mockReturnValueOnce(new Promise((resolve) => { finish = resolve }))
    fireEvent.click(screen.getByRole('button', { name: 'Next month' }))
    await waitFor(() => expect(mocks.fetchList).toHaveBeenCalledTimes(2))
    expect(eventByName('R-1')).toBeTruthy()
    finish({ data: [], meta: { doctype: 'Sales', total: 0 } })
    await waitFor(() => expect(eventByName('R-1')).toBeNull())
  })
})

function eventByName(name: string) {
  return within(monthGrid()).queryByRole('button', { name: new RegExp(`: ${name},`) })
}
