// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { makeField } from '@/lib/published-form'
import type { Field } from '@/types/undakit'
import { updateDocument } from '@/lib/api/resources'
import { resolveComponentEntry } from './registry'
import { requestRecordCreate } from './record-create'

vi.mock('@/lib/api/client', () => ({ api: { get: vi.fn().mockResolvedValue({ data: [] }), post: vi.fn(), forBusinessScope: vi.fn() } }))
vi.mock('@/lib/api/resources', async (importOriginal) => ({ ...(await importOriginal<typeof import('@/lib/api/resources')>()), updateDocument: vi.fn() }))

const FIELDS: Field[] = [
  makeField('register_name', 'Data', { label: 'Register Name', reqd: true }),
  makeField('float_amount', 'Currency', { label: 'Opening Float', reqd: true, precision: 2 }),
]

function renderTable(rows: Record<string, unknown>[] = []): void {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  client.setQueryData(['doctype', 'Register'], { doctype: { name: 'Register', title_field: 'register_name', fields: FIELDS }, permissions: { create: true, write: true, delete: true } })
  client.setQueryData(['site-settings'], { currency: 'KES', currency_precision: 2 })
  const Table = resolveComponentEntry('record_table')!.component
  render(<QueryClientProvider client={client}>
    <Table config={{ id: 't', type: 'record_table', region: 'main', position: 0, source_doctype: 'Register', desktop_columns: FIELDS.map((f) => f.fieldname) }} data={{ data: rows }} onAction={vi.fn()} />
  </QueryClientProvider>)
}

async function openEntryRow() {
  renderTable()
  act(() => requestRecordCreate('Register'))
  return within(screen.getAllByRole('table')[0])
}

describe('money in the entry row', () => {
  afterEach(cleanup)

  it('shows KES as the prefix, right-aligned decimal keypad input', async () => {
    const table = await openEntryRow()
    const control = table.getByLabelText('Opening Float, required') as HTMLInputElement
    expect(control.getAttribute('inputmode')).toBe('decimal')
    expect(control.className).toContain('text-right')
    expect(control.getAttribute('aria-required')).toBe('true')
    expect(control.closest('div')?.textContent).toContain('KES')
  })

  it('formats with separators on leave and keeps the typed number while focused', async () => {
    const table = await openEntryRow()
    const control = table.getByLabelText('Opening Float, required') as HTMLInputElement
    fireEvent.focus(control)
    fireEvent.change(control, { target: { value: '20000' } })
    expect(control.value).toBe('20000')
    fireEvent.blur(control)
    expect(control.value).toBe('20,000.00')
  })

  it('says what an amount looks like when the entry is not one', async () => {
    const table = await openEntryRow()
    const control = table.getByLabelText('Opening Float, required') as HTMLInputElement
    fireEvent.focus(control)
    fireEvent.change(control, { target: { value: '.' } })
    fireEvent.blur(control)
    expect(screen.getByRole('alert').textContent).toBe('Enter an amount, like 20,000.')
  })
})

describe('money in the inline cell', () => {
  const save = vi.mocked(updateDocument)

  beforeEach(() => {
    save.mockReset()
    save.mockResolvedValue({ name: 'REG-1', _version: '2' } as never)
  })
  afterEach(cleanup)

  async function editCell() {
    renderTable([{ name: 'REG-1', register_name: 'Till 1', float_amount: 1500, _version: '1' }])
    fireEvent.doubleClick(within(screen.getAllByRole('table')[0]).getByRole('button', { name: /Opening Float/ }))
    return screen.getByRole('textbox', { name: 'Edit Opening Float for Till 1' }) as HTMLInputElement
  }

  it('opens the money box in the cell with the accent edit border', async () => {
    const input = await editCell()
    expect(input.closest('div.border-ws-accent')).not.toBeNull()
    expect(input.getAttribute('inputmode')).toBe('decimal')
    expect(input.value).toBe('1500')
  })

  it('Enter commits the typed amount as a number', async () => {
    const input = await editCell()
    fireEvent.change(input, { target: { value: '2500' } })
    fireEvent.keyDown(input, { key: 'Enter' })
    await act(async () => { await Promise.resolve() })
    expect(save).toHaveBeenCalledWith('Register', 'REG-1', expect.objectContaining({ float_amount: 2500 }))
  })

  it('Escape restores the cell without saving', async () => {
    const input = await editCell()
    fireEvent.change(input, { target: { value: '9999' } })
    fireEvent.keyDown(input, { key: 'Escape' })
    await act(async () => { await Promise.resolve() })
    expect(save).not.toHaveBeenCalled()
    expect(screen.queryByRole('textbox', { name: 'Edit Opening Float for Till 1' })).toBeNull()
  })

  it('an amount that is not one stays in the cell with the error and is not saved', async () => {
    const input = await editCell()
    fireEvent.change(input, { target: { value: '.' } })
    fireEvent.keyDown(input, { key: 'Enter' })
    await act(async () => { await Promise.resolve() })
    expect(save).not.toHaveBeenCalled()
    expect(screen.getByRole('alert').textContent).toBe('Enter an amount, like 20,000.')
  })
})
