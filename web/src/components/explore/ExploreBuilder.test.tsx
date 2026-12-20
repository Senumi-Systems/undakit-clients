// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { ExploreRecordType } from '@/lib/api/explore'
import { ExploreBuilder } from './ExploreBuilder'
import type { Question } from './explore-model'
import { pickOption } from '@/test/select-field'

vi.mock('@/lib/api/explore', () => ({
  queryExplore: vi.fn(() => Promise.resolve({ result: { metrics: [], dimensions: [], rows: [] }, meta: {} })),
}))

const expense: ExploreRecordType = {
  record_type: 'Expense',
  label: 'Expense',
  time_field: 'creation',
  measures: [{ key: 'sum:amount', agg: 'sum', field: 'amount', label: 'Total amount' }],
  dimensions: [
    { path: 'category', label: 'Category', kind: 'Select', hops: 0 },
    { path: 'supplier.town', label: 'Town', kind: 'Data', hops: 1, group: 'Supplier ›' },
    { path: 'supplier.bank.branch', label: 'Branch', kind: 'Data', hops: 2, group: 'Supplier › Bank ›' },
  ],
}

const question: Question = {
  recordType: 'Expense', measure: 'sum:amount', by: '', grain: 'month', view: 'line', top: 10, filters: [], compare: false, choice: 'last_30_days', from: '2026-10-22', to: '2026-11-21',
}

function renderBuilder(next: Partial<Question> = {}, onChange = vi.fn()) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  render(
    <QueryClientProvider client={client}>
      <ExploreBuilder records={[expense]} record={expense} question={{ ...question, ...next }} onChange={onChange} />
    </QueryClientProvider>,
  )
  return onChange
}

afterEach(() => {
  cleanup()
})

describe('By trigger matches the selects', () => {
  it.each([
    ['the By trigger', () => screen.getByRole('button', { name: 'By: Nothing, one total' })],
    ['the Measure select', () => screen.getByRole('combobox', { name: 'Measure' })],
    ['the Over time select', () => screen.getByRole('combobox', { name: 'Over time' })],
  ])('%s carries the shared control box', (_name, pick) => {
    renderBuilder()
    const classes = pick().className.split(' ')
    for (const token of ['h-9', 'rounded-[8px]', 'border-[1.5px]', 'border-ws-line-control', 'bg-ws-paper', 'pr-9', 'text-sm', 'text-ws-ink', 'touch:min-h-11']) {
      expect(classes).toContain(token)
    }
    expect(classes).not.toContain('shadow-sm')
  })

  it('draws the same chevron size and position as the selects', () => {
    renderBuilder()
    const trigger = screen.getByRole('button', { name: 'By: Nothing, one total' })
    const chevron = trigger.parentElement?.querySelector('svg')
    expect(chevron?.getAttribute('class')).toContain('absolute')
    expect(chevron?.getAttribute('class')).toContain('text-ws-ink-3')
    expect(chevron?.getAttribute('width') ?? chevron?.getAttribute('height')).toBe('16')
  })
})

describe('By listbox', () => {
  it('lists the record own fields, then each link group with its distance', () => {
    renderBuilder()
    fireEvent.click(screen.getByRole('button', { name: 'By: Nothing, one total' }))
    expect(screen.getByRole('group', { name: 'Expense' })).toBeTruthy()
    expect(screen.getByRole('option', { name: /Category/ })).toBeTruthy()
    expect(screen.getByRole('option', { name: /Town/ }).textContent).toContain('1 link away')
    expect(screen.getByRole('option', { name: /Branch/ }).textContent).toContain('2 links away')
  })

  it.each([
    ['ArrowDown moves from the first option to the next', 'ArrowDown', 1],
    ['End moves to the last option', 'End', 3],
    ['Home returns to the first option', 'Home', 0],
  ])('%s', (_name, key, index) => {
    renderBuilder()
    fireEvent.click(screen.getByRole('button', { name: 'By: Nothing, one total' }))
    const listbox = screen.getByRole('listbox', { name: 'By' })
    const options = within(listbox).getAllByRole('option')
    options[0]?.focus()
    fireEvent.keyDown(listbox, { key })
    expect(document.activeElement).toBe(options[index])
  })

  it('picking a linked field sets the split and takes the range grain', () => {
    const onChange = renderBuilder({ view: 'line' })
    fireEvent.click(screen.getByRole('button', { name: 'By: Nothing, one total' }))
    fireEvent.click(screen.getByRole('option', { name: /Town/ }))
    expect(onChange).toHaveBeenCalledWith(expect.objectContaining({ by: 'supplier.town', grain: 'range', view: 'bar' }))
  })
})

describe('Over time and Groups', () => {
  it('time grains are off while a split is set', () => {
    renderBuilder({ by: 'category', grain: 'range' })
    fireEvent.click(screen.getByRole('combobox', { name: 'Over time' }))
    expect(screen.getByRole<HTMLButtonElement>('option', { name: 'By month' }).disabled).toBe(true)
  })

  it('Groups keeps the top count in the question', () => {
    const onChange = renderBuilder({ by: 'category', grain: 'range' })
    pickOption('Groups', 'Top 5, rest in Other')
    expect(onChange).toHaveBeenCalledWith(expect.objectContaining({ top: 5 }))
  })
})

describe('filter chips', () => {
  it('removes a filter through its labelled button', () => {
    const onChange = renderBuilder({ filters: [{ field: 'category', value: 'Rent', label: 'Rent', fieldLabel: 'Category' }] })
    fireEvent.click(screen.getByRole('button', { name: 'Remove filter Category is Rent' }))
    expect(onChange).toHaveBeenCalledWith(expect.objectContaining({ filters: [] }))
  })
})
