// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { makeField } from '@/lib/published-form'
import type { DocType, Field } from '@/types/undakit'
import { DocumentForm } from './DocumentForm'
import { UndakitApiError } from '@/lib/api/client'

const createDocument = vi.fn()
const fetchDoctypeSchema = vi.fn()

vi.mock('@/lib/api/client', async (importOriginal) => ({ ...(await importOriginal<Record<string, unknown>>()), api: { get: vi.fn().mockResolvedValue({ data: [] }), post: vi.fn(), forBusinessScope: vi.fn() } }))
vi.mock('@/lib/api/resources', () => ({ createDocument: (...args: unknown[]) => createDocument(...args) }))
vi.mock('@/lib/api/system', () => ({ fetchDoctypeSchema: (...args: unknown[]) => fetchDoctypeSchema(...args) }))
vi.mock('@tanstack/react-router', () => ({ useNavigate: () => vi.fn() }))

beforeEach(() => {
  createDocument.mockReset()
  createDocument.mockResolvedValue({ name: 'C-1' })
})
afterEach(cleanup)

const schemaWith = (fields: Field[]): DocType => ({ name: 'Customer', title_field: 'name', fields } as unknown as DocType)

function renderForm(fields: Field[]) {
  fetchDoctypeSchema.mockResolvedValue({ doctype: schemaWith(fields) })
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  client.setQueryData(['site-settings'], { currency: 'KES', currency_precision: 2 })
  return render(<QueryClientProvider client={client}><DocumentForm doctype="Customer" /></QueryClientProvider>)
}

const name = makeField('customer_name', 'Data', { label: 'Name', reqd: true })
const phone = makeField('phone', 'Data', { label: 'Phone', reqd: true })
const group = makeField('group', 'Data', { label: 'Group' })

describe('DocumentForm: form pattern', () => {
  it.each<[string, Field, string]>([
    ['required fields are marked in words', name, 'Name (required)'],
    ['optional fields are marked in words', group, 'Group (optional)'],
  ])('%s', async (_case, field, text) => {
    renderForm([field])
    expect(await screen.findByLabelText(text)).toBeTruthy()
  })

  it('shows no error on leaving a field before the first submit', async () => {
    renderForm([name])
    const input = await screen.findByLabelText('Name (required)')
    fireEvent.blur(input)
    expect(screen.queryByRole('alert')).toBeNull()
  })

  it('submit with missing required fields lists them as links, focuses the summary and does not save', async () => {
    renderForm([name, phone])
    await screen.findByLabelText('Name (required)')
    fireEvent.click(screen.getByRole('button', { name: 'Create' }))
    const summary = (await screen.findByText('Fix 2 things to save.')).closest('[role="alert"]')
    expect(summary).not.toBeNull()
    await waitFor(() => expect(document.activeElement).toBe(summary?.parentElement))
    expect(createDocument).not.toHaveBeenCalled()
  })

  it('an error link moves focus to its field', async () => {
    renderForm([name, phone])
    await screen.findByLabelText('Name (required)')
    fireEvent.click(screen.getByRole('button', { name: 'Create' }))
    const link = await screen.findByRole('link', { name: 'Name is required.' })
    act(() => { fireEvent.click(link) })
    expect(document.activeElement).toBe(document.getElementById('field-customer_name'))
  })

  it('after a submit, leaving a field re-validates it', async () => {
    renderForm([name])
    const input = await screen.findByLabelText('Name (required)')
    fireEvent.click(screen.getByRole('button', { name: 'Create' }))
    await screen.findByText('Fix 1 thing to save.')
    fireEvent.change(input, { target: { value: 'Wanjiku' } })
    fireEvent.change(input, { target: { value: '' } })
    fireEvent.blur(input)
    expect(await screen.findAllByText('Name is required.')).not.toHaveLength(0)
  })

  it('a save failure shows as an alert and keeps the form', async () => {
    createDocument.mockRejectedValueOnce(new Error('Server says no'))
    renderForm([name])
    const input = await screen.findByLabelText('Name (required)')
    fireEvent.change(input, { target: { value: 'Wanjiku' } })
    fireEvent.click(screen.getByRole('button', { name: 'Create' }))
    expect(await screen.findByText('Server says no')).toBeTruthy()
    expect(screen.getByLabelText('Name (required)')).toBeTruthy()
  })
})

describe('DocumentForm: refused saves', () => {
  it('puts each field message on its field, child-row messages on the table, and the rest in the summary', async () => {
    const tableNo = makeField('dining_table', 'Data', { label: 'Table' })
    const items = makeField('items', 'Table', { label: 'Items', options: 'Kitchen Order Line' })
    const menuItem = makeField('menu_item', 'Data', { label: 'Menu item' })
    fetchDoctypeSchema.mockImplementation((doctype: string) => Promise.resolve({
      doctype: doctype === 'Kitchen Order Line'
        ? { name: doctype, title_field: 'menu_item', fields: [menuItem] }
        : { name: 'Customer', title_field: 'name', fields: [tableNo, items] },
    }))
    createDocument.mockRejectedValueOnce(new UndakitApiError('validation failed', 'kernel.VALIDATION_FAILED', 400, undefined, { fields: [
      { doctype: 'Customer', field: 'dining_table', type: 'LinkValidationError', message: 'The table you picked no longer exists. Choose another one.' },
      { doctype: 'Kitchen Order Line', field: 'menu_item', type: 'LinkValidationError', message: 'The menu item you picked no longer exists.' },
      { doctype: 'Journal Entry', type: 'ValidationError', message: 'Debits and credits must be equal.' },
    ] }))
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    client.setQueryData(['site-settings'], { currency: 'KES', currency_precision: 2 })
    render(<QueryClientProvider client={client}><DocumentForm doctype="Customer" /></QueryClientProvider>)
    await screen.findByLabelText(/^Table/)
    fireEvent.click(screen.getByRole('button', { name: 'Create' }))

    // A field message shows beside its field and in the list of things to fix.
    expect((await screen.findAllByText('The table you picked no longer exists. Choose another one.')).length).toBeGreaterThan(0)
    // A child-row message shows on its table, and in the list of things to fix.
    expect((await screen.findAllByText('The menu item you picked no longer exists.')).length).toBeGreaterThan(0)
    expect(screen.getByText('Please fix the highlighted fields and try again. Debits and credits must be equal.')).toBeTruthy()
    expect(screen.queryByText('validation failed')).toBeNull()
    expect(screen.queryByText(/kernel\.VALIDATION_FAILED/)).toBeNull()
  })
})
