// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen, within } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { makeField } from '@/lib/published-form'
import type { Field, FieldType } from '@/types/undakit'
import { EditableGrid } from './EditableGrid'
import { FieldRenderer } from './FieldRenderer'

vi.mock('@/lib/api/client', () => ({ api: { get: vi.fn().mockResolvedValue({ data: [] }), post: vi.fn(), forBusinessScope: vi.fn() } }))

afterEach(cleanup)

const wrap = (node: React.ReactNode) => {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  client.setQueryData(['site-settings'], { currency: 'KES', currency_precision: 2 })
  client.setQueryData(['doctype', 'Location'], { doctype: { name: 'Location', title_field: 'name', fields: [] }, permissions: {} })
  return render(<QueryClientProvider client={client}>{node}</QueryClientProvider>)
}

const cell = (fieldtype: FieldType, extra: Partial<Field> = {}) => makeField('thing', fieldtype, { label: 'Thing', ...extra })

describe('FieldRenderer in a grid cell (hideLabel)', () => {
  it.each<[FieldType, Partial<Field>]>([
    ['Data', {}], ['Text', {}], ['Int', {}], ['Float', {}], ['Currency', {}], ['Date', {}], ['Check', {}],
    ['Select', { options: 'A\nB' }], ['Link', { options: 'Location' }],
  ])('%s control is named by the column and never shows its label', (fieldtype, extra) => {
    wrap(<FieldRenderer field={cell(fieldtype, extra)} value="" onChange={() => undefined} disabled={false} compact hideLabel />)
    const shown = screen.queryAllByText('Thing').filter((el) => !el.closest('.sr-only'))
    expect(shown).toHaveLength(0)
    expect(screen.getAllByLabelText('Thing').length).toBeGreaterThan(0)
  })

  it.each<[FieldType, Partial<Field>]>([['Data', {}], ['Int', {}], ['Currency', {}], ['Select', { options: 'A' }], ['Link', { options: 'Location' }]])('%s control keeps "required" in the name without a visible asterisk', (fieldtype, extra) => {
    wrap(<FieldRenderer field={cell(fieldtype, { ...extra, reqd: true })} value="" onChange={() => undefined} disabled={false} compact hideLabel />)
    expect(screen.getAllByLabelText('Thing, required').length).toBeGreaterThan(0)
    expect(screen.queryByText('(required)')).toBeNull()
  })

  it.each<FieldType>(['Int', 'Float', 'Currency'])('%s control is right aligned', (fieldtype) => {
    wrap(<FieldRenderer field={cell(fieldtype)} value="" onChange={() => undefined} disabled={false} compact hideLabel />)
    expect(screen.getByLabelText('Thing').className).toContain('text-right')
  })

  it('keeps the visible label in normal forms', () => {
    wrap(<FieldRenderer field={cell('Data', { reqd: true })} value="" onChange={() => undefined} disabled={false} />)
    const input = screen.getByLabelText('Thing (required)')
    expect(input.getAttribute('id')).toBe('field-thing')
    expect(screen.getByText('Thing').closest('label')?.classList.contains('sr-only')).toBe(false)
  })
})

describe('EditableGrid header', () => {
  const columns = [
    { fieldname: 'item', label: 'Item', fieldtype: 'Link' as const, read_only: false, reqd: true },
    { fieldname: 'qty', label: 'Quantity', fieldtype: 'Int' as const, read_only: false },
    { fieldname: 'amount', label: 'Amount', fieldtype: 'Currency' as const, read_only: false },
  ]
  const mount = () => render(<EditableGrid label="Lines" columns={columns} rows={[{ item: '', qty: '', amount: '' }]} onChange={() => undefined} onAddRow={() => undefined} />)

  it('marks required columns quietly and names them as required', () => {
    mount()
    const header = screen.getByRole('columnheader', { name: 'Item (required)' })
    expect(within(header).getByText('(required)')).toBeTruthy()
    expect(screen.getByRole('columnheader', { name: 'Quantity' })).toBeTruthy()
  })

  it.each([['Item', false], ['Quantity', true], ['Amount', true]])('%s header and cells align right: %s', (name, numeric) => {
    mount()
    const header = screen.getByRole('columnheader', { name: new RegExp(`^${name}`) })
    expect(header.className.includes('text-right')).toBe(numeric)
    expect(within(header).getByText(name).getAttribute('title')).toBe(name)
    if (name !== 'Item') expect(screen.getByLabelText(`${name}, row 1`).className.includes('text-right')).toBe(numeric)
  })

  it('scrolls inside its own container so hidden labels never widen the page, and the remove column has a header spacer', () => {
    render(<EditableGrid label="Lines" columns={columns} rows={[{ item: '', qty: '', amount: '' }]} onChange={() => undefined} onAddRow={() => undefined} onRemove={() => undefined} />)
    const grid = screen.getByRole('grid')
    expect(grid.className).toContain('relative')
    expect(grid.className).toContain('overflow-auto')
    expect(screen.getAllByRole('row')[0].querySelector('[aria-hidden="true"].w-8')).not.toBeNull()
  })

  it('keeps the header row sticky with a distinct background', () => {
    mount()
    const row = screen.getAllByRole('row')[0]
    expect(row.className).toContain('sticky')
    expect(row.className).toContain('bg-muted')
  })
})
