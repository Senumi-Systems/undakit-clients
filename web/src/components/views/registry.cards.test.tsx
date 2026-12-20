// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { makeField } from '@/lib/published-form'
import type { Field } from '@/types/undakit'
import { resolveComponentEntry } from './registry'
import { RecordViewRouteContext, type RecordView } from './record-views'

vi.mock('@/lib/api/client', () => ({ api: { get: vi.fn().mockResolvedValue({ data: [] }), post: vi.fn(), forBusinessScope: vi.fn() } }))

const FIELDS: Field[] = [
  makeField('register_name', 'Data', { label: 'Register Name' }),
  makeField('phone', 'Data', { label: 'Phone' }),
  makeField('owes', 'Currency', { label: 'Owes' }),
]

const ROWS = [
  { name: 'REG-1', register_name: 'Person One', phone: '0712', owes: 500, _version: '1' },
  { name: 'REG-2', register_name: 'Person Two', phone: '0722', owes: 0, _version: '1' },
]

function renderList(view: RecordView, rows = ROWS) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  client.setQueryData(['doctype', 'Register'], { doctype: { name: 'Register', title_field: 'register_name', fields: FIELDS }, permissions: { create: true, write: true, delete: true } })
  client.setQueryData(['site-settings'], { currency: 'KES', currency_precision: 2 })
  const Table = resolveComponentEntry('record_table')!.component
  return render(<QueryClientProvider client={client}>
    <RecordViewRouteContext.Provider value={{ view, views: ['grid', 'cards'], setView: vi.fn() }}>
      <Table
        config={{ id: 't', type: 'record_table', region: 'main', position: 0, label: 'Registers', source_doctype: 'Register', desktop_columns: FIELDS.map((field) => field.fieldname) }}
        data={{ data: rows, meta: { total: rows.length, limit: 50, page: 1, server_filtered: true } }}
        searchValue=""
        onAction={vi.fn()}
      />
    </RecordViewRouteContext.Provider>
  </QueryClientProvider>)
}

afterEach(() => cleanup())

describe('record list in the Cards view', () => {
  it('shows one card per row and no table', async () => {
    renderList('cards')
    expect(await screen.findByRole('button', { name: 'Person One' })).toBeTruthy()
    expect(screen.getByRole('list', { name: 'Records' }).querySelectorAll('[role="listitem"]')).toHaveLength(2)
    expect(screen.queryByRole('table')).toBeNull()
  })

  it('selects through a card checkbox and offers the same bulk bar as the grid', async () => {
    renderList('cards')
    fireEvent.click(await screen.findByRole('checkbox', { name: 'Select Person Two' }))
    const bar = await screen.findByRole('toolbar', { name: 'Selected rows' })
    expect(within(bar).getByText('1 selected')).toBeTruthy()
  })

  it('keeps the table for the Grid view', async () => {
    renderList('grid')
    expect(await screen.findByRole('table', { name: 'Registers' })).toBeTruthy()
    expect(screen.queryByRole('list', { name: 'Records' })).toBeNull()
  })
})
