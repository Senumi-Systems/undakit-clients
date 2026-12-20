// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { ExploreRecordType, ExploreRow } from '@/lib/api/explore'
import { ExploreResult, type ResultState } from './ExploreResult'
import type { Question } from './explore-model'
import type { DrillTarget } from '@/components/drill/drill-model'

const expense: ExploreRecordType = {
  record_type: 'Expense',
  label: 'Expense',
  time_field: 'creation',
  measures: [{ key: 'sum:amount', agg: 'sum', field: 'amount', label: 'Total amount', format: 'currency' }],
  dimensions: [{ path: 'category', label: 'Category', kind: 'Select', hops: 0 }],
}

const question: Question = {
  recordType: 'Expense', measure: 'sum:amount', by: 'category', grain: 'range', view: 'table', top: 10, filters: [], compare: false, choice: 'last_30_days', from: '2026-10-22', to: '2026-11-21',
}

const row = (group: string, value: string | null, extra: Partial<ExploreRow> = {}): ExploreRow => ({ bucket: '2026-10-22', group: [group], values: [value], ...extra })

function renderResult(state: ResultState, next: Partial<Question> = {}, handlers: Partial<Record<'onChange' | 'onRetry' | 'onChooseRange' | 'onPickOther', () => void>> & { onDrill?: (target: DrillTarget) => void } = {}) {
  const onChange = vi.fn()
  render(
    <ExploreResult
      question={{ ...question, ...next }}
      record={expense}
      state={state}
      today="2026-11-21"
      currency="KES"
      precision={0}
      onChange={handlers.onChange ? (value) => { onChange(value); handlers.onChange?.() } : onChange}
      onChooseRange={handlers.onChooseRange ?? vi.fn()}
      onRetry={handlers.onRetry ?? vi.fn()}
      onPickOther={handlers.onPickOther ?? vi.fn()}
      onDrill={handlers.onDrill ?? vi.fn()}
    />,
  )
  return onChange
}

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
})

describe('blank states', () => {
  it.each([
    { name: 'no data in range', state: { kind: 'data', result: { metrics: [], dimensions: [], rows: [row('Rent', '0')] }, meta: {} } as ResultState, title: 'No expenses in this range', button: 'Show last 7 days', next: {} },
    { name: 'range too long', state: { kind: 'too-long', days: 730 } as ResultState, title: 'That’s too many days to show one by one', button: 'Show by week instead', next: { grain: 'day' as const } },
    { name: 'error', state: { kind: 'error' } as ResultState, title: 'Couldn’t load this report', button: 'Try again', next: {} },
    { name: 'no permission', state: { kind: 'forbidden' } as ResultState, title: 'You can’t see expenses', button: 'Pick other records', next: {} },
  ])('$name shows its title and one button', ({ state, title, button, next }) => {
    renderResult(state, next)
    expect(screen.getByText(title)).toBeTruthy()
    expect(screen.getByRole('button', { name: button })).toBeTruthy()
  })

  it('too long offers the next coarser grain', () => {
    const onChange = renderResult({ kind: 'too-long', days: 730 }, { grain: 'day' })
    fireEvent.click(screen.getByRole('button', { name: 'Show by week instead' }))
    expect(onChange).toHaveBeenCalledWith(expect.objectContaining({ grain: 'week' }))
  })

  it('error retries the query', () => {
    const onRetry = vi.fn()
    renderResult({ kind: 'error' }, {}, { onRetry })
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }))
    expect(onRetry).toHaveBeenCalledTimes(1)
  })

  it('loading marks the result busy with a status', () => {
    renderResult({ kind: 'loading' })
    expect(screen.getByRole('status', { name: 'Loading the report' })).toBeTruthy()
  })
})

describe('result table', () => {
  it('shows a total row and a change dash when there is nothing to compare', () => {
    renderResult({ kind: 'data', result: { metrics: [], dimensions: ['category'], rows: [row('Rent', '300'), row('Wages', '100')] }, meta: {} }, {}, {})
    const table = screen.getByRole('table')
    expect(within(table).getByText('Total')).toBeTruthy()
    expect(within(table).getByText('KES 400')).toBeTruthy()
  })

  it('with Compare on, a missing period-before reads as a dash, never +100%', () => {
    renderResult({ kind: 'data', result: { metrics: [], dimensions: ['category'], rows: [row('Rent', '300')], previous: [row('Rent', null)] }, meta: {} }, { compare: true })
    const table = screen.getByRole('table')
    expect(within(table).getAllByText('—').length).toBeGreaterThan(0)
    expect(within(table).queryByText(/\+100/)).toBeNull()
  })

  it('exports the rows as a CSV file', () => {
    const create = vi.fn(() => 'blob:csv')
    const revoke = vi.fn()
    vi.stubGlobal('URL', Object.assign(URL, { createObjectURL: create, revokeObjectURL: revoke }))
    renderResult({ kind: 'data', result: { metrics: [], dimensions: ['category'], rows: [row('Rent', '300')] }, meta: {} })
    fireEvent.click(screen.getByRole('button', { name: 'Export CSV' }))
    expect(create).toHaveBeenCalledTimes(1)
    expect(revoke).toHaveBeenCalledWith('blob:csv')
    vi.unstubAllGlobals()
  })
})

describe('bars', () => {
  it('shows Other last, as a grey row, and the history note while it builds', () => {
    renderResult({ kind: 'data', result: { metrics: [], dimensions: ['category'], rows: [row('__other__', '50', { label: 'Other' }), row('Rent', '300')] }, meta: { history: { state: 'building', progress: 0.4 } } }, { view: 'bar' })
    expect(screen.getByText(/Still building history for expenses/)).toBeTruthy()
    const list = screen.getByRole('list', { name: /Total amount of expense/ })
    const names = within(list).getAllByRole('listitem').map((item) => item.textContent)
    expect(names[0]).toContain('Rent')
    expect(names[1]).toContain('Other')
  })
})

describe('drill from the result', () => {
  const groups = (values: ExploreRow[]): ResultState => ({ kind: 'data', result: { metrics: [], dimensions: ['category'], rows: values }, meta: {} })

  it('a bar row is a button named with its value; Other is not', () => {
    renderResult(groups([row('Transport', '38450'), row('__other__', '900', { label: 'Other (2)' })]), { view: 'bar', by: 'category', grain: 'range' })
    expect(screen.getByRole('button', { name: /^Transport: KES\s38,450\. Select to see the records\.$/ })).toBeTruthy()
    expect(screen.queryByRole('button', { name: /Other/ })).toBeNull()
  })

  it('a table name opens the drill of its group, with the question filters and the range', () => {
    const onDrill = vi.fn()
    renderResult(groups([row('Transport', '38450')]), { view: 'table', by: 'category', grain: 'range', from: '2026-09-01', to: '2026-11-21', filters: [{ field: 'status', value: 'Paid', label: 'Paid', fieldLabel: 'Status' }] }, { onDrill })
    fireEvent.click(screen.getByRole('button', { name: /^Transport: KES\s38,450\. Select to see the records\.$/ }))
    expect(onDrill).toHaveBeenCalledWith(expect.objectContaining({
      heading: 'Transport · expenses',
      rangeText: '1 Sep – 21 Nov 2026',
      request: expect.objectContaining({ from: '2026-09-01', to: '2026-11-21', group: { category: 'Transport' }, measure: expect.objectContaining({ record_type: 'Expense', agg: 'sum', field: 'amount', filters: [{ field: 'status', op: '=', value: 'Paid' }] }) }),
      unit: 'money',
    }))
  })
})
