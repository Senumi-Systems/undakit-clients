// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { RecordPhoneList, type RecordPhoneListProps } from './RecordPhoneList'

const ROWS = [
  { name: 'REG-1', register_name: 'Grace Wanjiku', phone: '0712', group: 'Retail', amount: 2728 },
  { name: 'REG-2', register_name: 'Peter Mwangi', phone: '0722', group: 'Wholesale', amount: 0 },
]

function renderList(overrides: Partial<RecordPhoneListProps> = {}) {
  const props: RecordPhoneListProps = {
    rows: ROWS,
    label: 'Customers list',
    columns: { title: 'register_name', sub: ['phone', 'group'], value: 'amount' },
    displayValue: (row, column) => String(row[column] ?? ''),
    badgeOf: () => undefined,
    selected: new Set<string>(),
    onOpen: vi.fn(),
    onToggle: vi.fn(),
    ...overrides,
  }
  render(<RecordPhoneList {...props} />)
  return props
}

beforeEach(() => vi.useFakeTimers())
afterEach(() => {
  cleanup()
  vi.useRealTimers()
  vi.clearAllMocks()
})

describe('RecordPhoneList', () => {
  it('gives every row its own selection checkbox, named for the record', () => {
    renderList()
    const rows = within(screen.getByRole('list', { name: 'Customers list' })).getAllByRole('listitem')
    expect(rows).toHaveLength(2)
    expect(within(rows[0]).getByRole('checkbox', { name: 'Select Grace Wanjiku' })).toBeTruthy()
    expect(within(rows[1]).getByRole('checkbox', { name: 'Select Peter Mwangi' })).toBeTruthy()
  })

  it('opens the record on tap, and the checkbox does not open it', () => {
    const props = renderList()
    const rows = screen.getAllByRole('listitem')
    fireEvent.click(within(rows[0]).getByText('Grace Wanjiku'))
    expect(props.onOpen).toHaveBeenCalledWith('REG-1')
    fireEvent.click(within(rows[1]).getByRole('checkbox', { name: 'Select Peter Mwangi' }))
    expect(props.onToggle).toHaveBeenCalledWith('REG-2', true)
    expect(props.onOpen).toHaveBeenCalledTimes(1)
  })

  it('selects on a long press and does not open the record after it', () => {
    const props = renderList()
    const row = within(screen.getAllByRole('listitem')[0]).getByText('Grace Wanjiku')
    fireEvent.pointerDown(row)
    act(() => { vi.advanceTimersByTime(500) })
    expect(props.onToggle).toHaveBeenCalledWith('REG-1', true)
    fireEvent.pointerUp(row)
    fireEvent.click(row)
    expect(props.onOpen).not.toHaveBeenCalled()
  })

  it('cancels the long press when the finger lifts early', () => {
    const props = renderList()
    const row = within(screen.getAllByRole('listitem')[0]).getByText('Grace Wanjiku')
    fireEvent.pointerDown(row)
    act(() => { vi.advanceTimersByTime(200) })
    fireEvent.pointerUp(row)
    act(() => { vi.advanceTimersByTime(400) })
    expect(props.onToggle).not.toHaveBeenCalled()
    fireEvent.click(row)
    expect(props.onOpen).toHaveBeenCalledWith('REG-1')
  })

  it('shows a selected row with the selection tint and a checked box', () => {
    renderList({ selected: new Set(['REG-2']) })
    const rows = screen.getAllByRole('listitem')
    expect(rows[1].className).toContain('bg-ws-sel')
    expect(rows[0].className).not.toContain('bg-ws-sel')
    expect((within(rows[1]).getByRole('checkbox', { name: 'Select Peter Mwangi' }) as HTMLInputElement).checked).toBe(true)
  })
})
