// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { makeField } from '@/lib/published-form'
import type { Field } from '@/types/undakit'
import { resolveComponentEntry } from './registry'
import { requestRecordCreate } from './record-create'

vi.mock('@/lib/api/client', () => ({ api: { get: vi.fn().mockResolvedValue({ data: [] }), post: vi.fn(), forBusinessScope: vi.fn() } }))

afterEach(cleanup)

const FIELDS: Field[] = [
  makeField('register_name', 'Data', { label: 'Register Name', reqd: true }),
  makeField('location', 'Link', { label: 'Location', options: 'Location' }),
  makeField('kind', 'Select', { label: 'Kind', options: 'Till\nBack office' }),
  makeField('capacity', 'Int', { label: 'Capacity' }),
  makeField('ratio', 'Float', { label: 'Ratio' }),
  makeField('float_amount', 'Currency', { label: 'Opening Float', reqd: true }),
  makeField('opened_on', 'Date', { label: 'Opened On' }),
  makeField('active', 'Check', { label: 'Active' }),
]

async function openEntryRow() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  client.setQueryData(['doctype', 'Register'], { doctype: { name: 'Register', title_field: 'register_name', fields: FIELDS }, permissions: { create: true, write: true, delete: true } })
  client.setQueryData(['doctype', 'Location'], { doctype: { name: 'Location', title_field: 'name', fields: [] }, permissions: {} })
  client.setQueryData(['site-settings'], { currency: 'KES', currency_precision: 2 })
  const Table = resolveComponentEntry('record_table')!.component
  render(<QueryClientProvider client={client}>
    <Table config={{ id: 't', type: 'record_table', region: 'main', position: 0, source_doctype: 'Register', desktop_columns: FIELDS.map((f) => f.fieldname) }} data={{ data: [] }} onAction={vi.fn()} />
  </QueryClientProvider>)
  // The list header's New button sends the same request; the table opens its entry row.
  act(() => requestRecordCreate('Register'))
  return within(screen.getAllByRole('table')[0])
}

const visibleText = (label: string) => screen.queryAllByText(label).filter((el) => !el.closest('.sr-only') && !el.closest('[aria-hidden="true"]'))

describe('record table entry row', () => {
  it.each(FIELDS.map((f) => [f.fieldtype, f] as const))('%s cell shows its label only in the column header and keeps the column name as its accessible name', async (_type, field) => {
    const table = await openEntryRow()
    const shown = visibleText(field.label)
    expect(shown).toHaveLength(1)
    expect(shown[0].closest('th')).not.toBeNull()
    const control = table.getByLabelText(field.reqd ? `${field.label}, required` : field.label)
    // Select and Date are the designed controls: a trigger button each (the list is drawn when it opens).
    const tag = field.fieldtype === 'Select' || field.fieldtype === 'Date' ? 'BUTTON' : 'INPUT'
    expect(control.tagName).toBe(tag)
  })

  it('keeps the Link cell as one labelled combobox named Location', async () => {
    const table = await openEntryRow()
    expect(table.getAllByRole('combobox', { name: 'Location' })).toHaveLength(1)
    expect(table.getAllByText('Location').filter((el) => !el.classList.contains('sr-only'))).toHaveLength(1)
  })

  it.each([
    ['Register Name', true],
    ['Opening Float', true],
    ['Location', false],
    ['Capacity', false],
  ])('column %s has no required star in its header; required lives on the entry control: %s', async (label, required) => {
    const table = await openEntryRow()
    const header = screen.getByRole('columnheader', { name: new RegExp(`^${label}`) })
    expect(header.textContent).not.toContain('*')
    expect(header.textContent).not.toContain('required')
    const control = table.getByLabelText(required ? `${label}, required` : label)
    expect(control.getAttribute('aria-required') === 'true').toBe(required)
  })

  it.each([['Capacity', true], ['Ratio', true], ['Opening Float', true], ['Register Name', false], ['Location', false], ['Opened On', false]])('column %s is right aligned: %s', async (label, numeric) => {
    await openEntryRow()
    const header = screen.getByRole('columnheader', { name: new RegExp(`^${label}`) })
    expect(header.className.includes('text-right')).toBe(numeric)
  })

  it.each([['Capacity', true], ['Ratio', true], ['Opening Float', true], ['Register Name', false], ['Opened On', false]])('entry control for %s is right aligned: %s', async (label, numeric) => {
    const table = await openEntryRow()
    const control = table.getByLabelText(label === 'Opening Float' ? 'Opening Float, required' : label === 'Register Name' ? 'Register Name, required' : label)
    expect(control.className.includes('text-right')).toBe(numeric)
  })

  it('truncates long header labels with a title tooltip and keeps a minimum column width', async () => {
    await openEntryRow()
    const header = screen.getByRole('columnheader', { name: /^Location/ })
    expect(within(header).getByText('Location').getAttribute('title')).toBe('Location')
    expect(header.className).toContain('min-w-')
  })
})

describe('record table quick-create row', () => {
  it('sits at the top of the body with its designed hint row beneath', async () => {
    const table = await openEntryRow()
    const firstRow = table.getAllByRole('row').find((row) => row.closest('tbody'))
    expect(firstRow?.getAttribute('data-quick-entry-row')).toBe('true')
    expect(screen.getByText('Enter moves to the next field and saves from the last one. Tab moves between fields. Esc cancels.')).toBeTruthy()
  })

  it('cancels on Esc from any field', async () => {
    const table = await openEntryRow()
    fireEvent.keyDown(table.getByLabelText('Register Name, required'), { key: 'Escape' })
    expect(document.querySelector('[data-quick-entry-row]')).toBeNull()
  })
})
