// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { makeField } from '@/lib/published-form'
import type { DocType } from '@/types/undakit'
import { resolveComponentEntry } from './registry'
import { RecordPanelRouteContext, type RecordPanelRoute } from './record-panel-route'

vi.mock('@/lib/api/client', () => ({ api: { get: vi.fn().mockResolvedValue({ data: [] }), post: vi.fn(), forBusinessScope: vi.fn() } }))

const ROWS = [{ name: 'REG-1', register_name: 'Front', _version: '1' }]

// Renders the list for one record type; `ownerId` makes the type owner-controlled (no generic record read).
function renderList(ownerId?: string) {
  const doctype = { name: 'Register', title_field: 'register_name', fields: [makeField('register_name', 'Data', { label: 'Register Name' })], module_owner_id: ownerId, module_access: 'private' } as unknown as DocType
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  client.setQueryData(['doctype', 'Register'], { doctype, permissions: { create: true, write: true, delete: true }, workflow: undefined })
  client.setQueryData(['site-settings'], { currency: 'KES', currency_precision: 2 })
  const onAction = vi.fn()
  const Table = resolveComponentEntry('record_table')!.component
  render(<QueryClientProvider client={client}>
    <Table
      config={{ id: 't', type: 'record_table', region: 'main', position: 0, label: 'Registers', source_doctype: 'Register', desktop_columns: ['register_name'] }}
      data={{ data: ROWS, meta: { total: 1, limit: 10, page: 1 } }}
      searchValue=""
      onAction={onAction}
    />
  </QueryClientProvider>)
  return onAction
}

afterEach(() => cleanup())

describe('list row opening', () => {
  it.each([
    { name: 'owner-controlled type opens the full record route', ownerId: 'ledger', routed: true },
    { name: 'unowned type opens the record panel', ownerId: undefined, routed: false },
  ])('$name', ({ ownerId, routed }) => {
    const onAction = renderList(ownerId)
    fireEvent.click(screen.getAllByText('Front')[0].closest('tr')!)
    if (routed) expect(onAction).toHaveBeenCalledWith('select', { name: 'REG-1' })
    else expect(onAction).not.toHaveBeenCalled()
    expect(Boolean(screen.queryByRole('dialog'))).toBe(!routed)
  })
})

// Renders the list with the open record supplied by the list route (the URL), as the workspace list does.
function renderRouted(route: RecordPanelRoute) {
  const doctype = { name: 'Register', title_field: 'register_name', fields: [makeField('register_name', 'Data', { label: 'Register Name' })] } as unknown as DocType
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  client.setQueryData(['doctype', 'Register'], { doctype, permissions: { create: true, write: true, delete: true }, workflow: undefined })
  client.setQueryData(['site-settings'], { currency: 'KES', currency_precision: 2 })
  const Table = resolveComponentEntry('record_table')!.component
  render(<QueryClientProvider client={client}>
    <RecordPanelRouteContext.Provider value={route}>
      <Table
        config={{ id: 't', type: 'record_table', region: 'main', position: 0, label: 'Registers', source_doctype: 'Register', desktop_columns: ['register_name'] }}
        data={{ data: ROWS, meta: { total: 1, limit: 10, page: 1 } }}
        searchValue=""
        onAction={vi.fn()}
      />
    </RecordPanelRouteContext.Provider>
  </QueryClientProvider>)
}

describe('record panel URL state', () => {
  it('opens by pushing the record into the URL', () => {
    const setName = vi.fn()
    renderRouted({ name: null, setName })
    fireEvent.click(screen.getAllByText('Front')[0].closest('tr')!)
    expect(setName).toHaveBeenCalledWith('REG-1', { replace: false })
  })

  it('reopens the panel from the URL on reload', () => {
    renderRouted({ name: 'REG-1', setName: vi.fn() })
    expect(screen.getByRole('dialog')).toBeTruthy()
  })

  it('opens a new-record panel from the URL, titled as a new record', () => {
    renderRouted({ name: null, creating: true, setName: vi.fn() })
    expect(screen.getByRole('dialog', { name: 'New register' })).toBeTruthy()
  })

  it('closes by replacing the URL without the record', () => {
    const setName = vi.fn()
    renderRouted({ name: 'REG-1', setName })
    fireEvent.click(screen.getByRole('button', { name: 'Close' }))
    expect(setName).toHaveBeenCalledWith(null, { replace: true })
  })
})
