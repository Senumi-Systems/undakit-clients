// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { makeField } from '@/lib/published-form'
import type { Field } from '@/types/undakit'
import { resolveComponentEntry } from './registry'
import { useUIStore } from '@/lib/ui-store'

vi.mock('@/lib/api/client', () => ({ api: { get: vi.fn().mockResolvedValue({ data: [] }), post: vi.fn(), forBusinessScope: vi.fn() } }))

const FIELDS: Field[] = [
  makeField('register_name', 'Data', { label: 'Register Name' }),
  makeField('phone', 'Data', { label: 'Phone', read_only: true }),
  makeField('owes', 'Currency', { label: 'Owes', read_only: true, computed: 'credit_limit - paid' }),
]

function rowsOf(count: number) {
  return Array.from({ length: count }, (_, index) => ({ name: `REG-${index + 1}`, register_name: `Person ${index + 1}`, phone: '0712', owes: 0, _version: '1' }))
}

function renderTable(rows: Record<string, unknown>[], total: number, limit: number) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  client.setQueryData(['doctype', 'Register'], { doctype: { name: 'Register', title_field: 'register_name', fields: FIELDS }, permissions: { create: true, write: true, delete: true } })
  client.setQueryData(['site-settings'], { currency: 'KES', currency_precision: 2 })
  const Table = resolveComponentEntry('record_table')!.component
  return render(<QueryClientProvider client={client}>
    <Table
      config={{ id: 't', type: 'record_table', region: 'main', position: 0, label: 'Registers', source_doctype: 'Register', desktop_columns: FIELDS.map((field) => field.fieldname) }}
      data={{ data: rows, meta: { total, limit, page: 1, server_filtered: true } }}
      searchValue=""
      onAction={vi.fn()}
    />
  </QueryClientProvider>)
}

afterEach(() => cleanup())

describe('list page size and footer', () => {
  it('shows every row of a 12-row list on one page, with no pagination and the complete-list footer', async () => {
    renderTable(rowsOf(12), 12, 50)
    expect(await screen.findByText('1 to 12 of 12')).toBeTruthy()
    expect(screen.queryByRole('navigation', { name: 'Records pagination' })).toBeNull()
    expect(screen.getAllByRole('row').filter((row) => row.hasAttribute('data-record-row'))).toHaveLength(12)
  })

  it('pages only when the total is more than one page of 50', async () => {
    renderTable(rowsOf(50), 120, 50)
    expect(await screen.findByText('1 to 50 of 120')).toBeTruthy()
    expect(screen.getByRole('navigation', { name: 'Records pagination' })).toBeTruthy()
  })
})

describe('match count for the page header', () => {
  it('publishes the list\'s own total, and clears it when the list closes', async () => {
    useUIStore.setState({ listMatches: {} })
    const view = renderTable(rowsOf(3), 3, 50)
    await screen.findByText('1 to 3 of 3')
    expect(useUIStore.getState().listMatches.Register).toBe(3)
    view.unmount()
    expect(useUIStore.getState().listMatches.Register).toBeUndefined()
  })
})

describe('column header marks', () => {
  it('shows only the formula mark on a computed column, even when it is read-only', async () => {
    renderTable(rowsOf(1), 1, 50)
    const header = await screen.findByRole('columnheader', { name: /Owes/ })
    expect(within(header).queryByTitle('Read-only')).toBeNull()
    const mark = within(header).getByTitle('credit_limit - paid')
    const label = within(header).getByText('Owes')
    expect(label.compareDocumentPosition(mark) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  })

  it('shows the lock before the label on a read-only column that is not computed', async () => {
    renderTable(rowsOf(1), 1, 50)
    const header = await screen.findByRole('columnheader', { name: /Phone/ })
    const lock = within(header).getByTitle('Read-only')
    const label = within(header).getByText('Phone')
    expect(lock.compareDocumentPosition(label) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(within(header).queryByTitle(/credit_limit/)).toBeNull()
  })
})

describe('footer key hints', () => {
  it('reads as designed, with each key in its own key cap', async () => {
    renderTable(rowsOf(1), 1, 50)
    const hint = await screen.findByText(/Double-click a cell to edit/)
    expect(hint.textContent).toBe('Double-click a cell to edit. ↑↓ move, ↵ open, Space select.')
    expect(within(hint).getAllByText(/^(↑|↓|↵|Space)$/).every((key) => key.className.includes('font-mono'))).toBe(true)
  })
})

describe('paging and select all matching', () => {
  function renderPaged(onAction = vi.fn()) {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    client.setQueryData(['doctype', 'Register'], { doctype: { name: 'Register', title_field: 'register_name', fields: FIELDS }, permissions: { create: true, write: true, delete: true } })
    client.setQueryData(['site-settings'], { currency: 'KES', currency_precision: 2 })
    const Table = resolveComponentEntry('record_table')!.component
    render(<QueryClientProvider client={client}>
      <Table config={{ id: 't', type: 'record_table', region: 'main', position: 0, label: 'Registers', source_doctype: 'Register', desktop_columns: FIELDS.map((field) => field.fieldname) }} data={{ data: rowsOf(50), meta: { total: 120, limit: 50, page: 1, server_filtered: true } }} searchValue="" onAction={onAction} />
    </QueryClientProvider>)
    return onAction
  }

  it('Next and the page field ask the list API for that page', () => {
    const onAction = renderPaged()
    fireEvent.click(screen.getByRole('button', { name: 'Next page' }))
    expect(onAction).toHaveBeenLastCalledWith('page', { page: 2 })
    const pageField = screen.getByRole('textbox', { name: 'Page number' })
    fireEvent.change(pageField, { target: { value: '99' } })
    fireEvent.keyDown(pageField, { key: 'Enter' })
    expect(onAction).toHaveBeenLastCalledWith('page', { page: 3 })
  })

  it('rows per page sends the page size, and the page size is capped at 200', () => {
    const onAction = renderPaged()
    fireEvent.click(screen.getByRole('combobox', { name: 'Rows per page' }))
    expect(screen.getAllByRole('option', { name: /^(50|100|200)$/ }).map((option) => option.textContent)).toEqual(['50', '100', '200'])
    fireEvent.click(screen.getByRole('option', { name: '100' }))
    expect(onAction).toHaveBeenLastCalledWith('page_size', { pageSize: 100 })
  })

  it('selecting every row on the page offers all matching records (named by the record type), and Clear selection undoes it', () => {
    const onAction = renderPaged()
    fireEvent.click(screen.getAllByRole('checkbox', { name: 'Select all rows on this page' })[0])
    fireEvent.click(screen.getByRole('button', { name: 'Select all 120 registers' }))
    expect(screen.getByText('All 120 registers are selected.')).toBeTruthy()
    expect(screen.getByText('Actions apply to this page only.')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Clear selection' }))
    expect(screen.queryByText(/are selected\./)).toBeNull()
    expect(onAction).not.toHaveBeenCalledWith('select', expect.anything())
  })

  it('a single row picked after select all drops the all-matching state', () => {
    renderPaged()
    fireEvent.click(screen.getAllByRole('checkbox', { name: 'Select all rows on this page' })[0])
    fireEvent.click(screen.getByRole('button', { name: 'Select all 120 registers' }))
    fireEvent.click(screen.getAllByRole('checkbox', { name: 'Select Person 1' })[0])
    expect(screen.queryByText('Actions apply to this page only.')).toBeNull()
    fireEvent.click(screen.getAllByRole('checkbox', { name: 'Select Person 1' })[0])
    expect(screen.getByText('All 50 on this page are selected.')).toBeTruthy()
    expect(screen.queryByText('Actions apply to this page only.')).toBeNull()
  })
})
