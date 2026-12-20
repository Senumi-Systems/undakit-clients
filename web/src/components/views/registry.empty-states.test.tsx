// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { makeField } from '@/lib/published-form'
import { newFilterRule } from '@/lib/list-filters'
import { useUIStore } from '@/lib/ui-store'
import type { Field } from '@/types/undakit'
import { resolveComponentEntry } from './registry'

const savedViews = vi.hoisted(() => ({ value: null as null | { views: never[]; selectedRoute: string; onSelect: (route: string) => void } }))
vi.mock('./record-table-saved-views', () => ({ useRecordTableSavedViews: () => savedViews.value }))
vi.mock('@/lib/api/client', () => ({ api: { get: vi.fn().mockResolvedValue({ data: [] }), post: vi.fn(), forBusinessScope: vi.fn() } }))

const FIELDS: Field[] = [
  makeField('register_name', 'Data', { label: 'Register Name' }),
  makeField('amount', 'Currency', { label: 'Amount' }),
]

function renderEmpty({ canCreate = true, searchValue = '', onAction = vi.fn() }: { canCreate?: boolean; searchValue?: string; onAction?: (actionId: string, context: Record<string, unknown>) => void } = {}) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  client.setQueryData(['doctype', 'Register'], { doctype: { name: 'Register', title_field: 'register_name', fields: FIELDS }, permissions: { create: canCreate, write: true, delete: true } })
  client.setQueryData(['site-settings'], { currency: 'KES', currency_precision: 2 })
  const Table = resolveComponentEntry('record_table')!.component
  render(<QueryClientProvider client={client}>
    <Table
      config={{ id: 't', type: 'record_table', region: 'main', position: 0, label: 'Registers', source_doctype: 'Register', desktop_columns: ['register_name', 'amount'] }}
      data={{ data: [], meta: { total: 0, limit: 10, page: 1, server_filtered: true } }}
      searchValue={searchValue}
      onAction={onAction}
    />
  </QueryClientProvider>)
  return onAction
}

afterEach(() => {
  cleanup()
  vi.clearAllMocks()
  savedViews.value = null
  useUIStore.setState({ filterStates: {} })
})

describe('designed empty states', () => {
  it.each([
    ['no records, may create: title, text and the New action', true, 'No register yet', true],
    ['no records, may not create: no New action', false, 'No register yet', false],
  ])('%s', (_name, canCreate, title, hasNew) => {
    renderEmpty({ canCreate })
    expect(screen.getByRole('heading', { name: title })).toBeTruthy()
    expect(screen.getByText('Records you add show here as a grid you can sort, filter and edit in place.')).toBeTruthy()
    expect(Boolean(screen.queryByRole('button', { name: 'New register' }))).toBe(hasNew)
    expect(screen.queryByRole('table')).toBeNull()
  })

  it('the New action opens the create flow the header button uses', () => {
    const listener = vi.fn()
    window.addEventListener('undakit:record-create', listener)
    renderEmpty()
    fireEvent.click(screen.getByRole('button', { name: 'New register' }))
    expect(listener).toHaveBeenCalledWith(expect.objectContaining({ detail: { doctype: 'Register' } }))
    window.removeEventListener('undakit:record-create', listener)
  })

  it('search with no results: names the search, Clear search clears it', () => {
    const onAction = renderEmpty({ searchValue: 'zzz' })
    expect(screen.getByRole('heading', { name: 'Nothing matches “zzz”' })).toBeTruthy()
    expect(screen.getByText('Clear the search to see everything.')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Clear search' }))
    expect(onAction).toHaveBeenCalledWith('search', { value: '' })
    expect(screen.getByText('Esc')).toBeTruthy()
  })

  it('a saved view with no rows: Show all selects the All view', () => {
    const onSelect = vi.fn()
    savedViews.value = { views: [], selectedRoute: 'owed', onSelect }
    renderEmpty()
    expect(screen.getByRole('heading', { name: 'No registers match these filters' })).toBeTruthy()
    expect(screen.getByText('Clear it to see everything.')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Clear filters' }))
    expect(onSelect).toHaveBeenCalledWith('')
  })

  it('filter rules with no rows: Show all clears the rules', () => {
    const rule = { ...newFilterRule(FIELDS[0])!, value: 'Front' }
    useUIStore.setState({ filterStates: { Register: { match: 'all', rules: [rule] } } })
    renderEmpty()
    expect(screen.getByRole('heading', { name: 'No registers match these filters' })).toBeTruthy()
    act(() => { fireEvent.click(screen.getByRole('button', { name: 'Clear filters' })) })
    expect(useUIStore.getState().filterStates.Register.rules).toEqual([])
  })
})
