// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { makeField } from '@/lib/published-form'
import { fetchDocument, fetchList } from '@/lib/api/resources'
import { fetchDoctypeSchema } from '@/lib/api/system'
import { uploadFileWithProgress } from '@/lib/api/files'
import { PanelAttachmentDrop, PanelChildRows, type PanelChildRowsProps } from './PanelRowsEditor'

vi.mock('@/lib/api/resources', () => ({ fetchDocument: vi.fn(), fetchList: vi.fn() }))
vi.mock('@/lib/api/system', () => ({ fetchDoctypeSchema: vi.fn() }))
vi.mock('@/lib/api/files', () => ({ uploadFileWithProgress: vi.fn(), attachmentUrl: vi.fn() }))

const ROW_FIELDS = [
  makeField('product', 'Link', { label: 'Product', options: 'Product' }),
  makeField('qty', 'Int', { label: 'Qty' }),
  makeField('unit_price', 'Currency', { label: 'Unit price', linked_field: 'product.selling_price' }),
]
const COLUMNS = ROW_FIELDS
const FORMAT = (column: { fieldtype: string }, value: unknown) => (column.fieldtype === 'Currency' ? `KES ${value}` : String(value ?? ''))

function renderRows(overrides: Partial<PanelChildRowsProps> = {}) {
  const onRowsChange = vi.fn()
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  const items = makeField('items', 'Table', { label: 'Items', options: 'Sale Item' })
  render(
    <QueryClientProvider client={client}>
      <PanelChildRows field={items} rows={[{ product: 'Unga 2 kg', qty: 10, unit_price: 230 }]} rowFields={ROW_FIELDS} columns={COLUMNS} currency="KES" formatValue={FORMAT} onRowsChange={onRowsChange} {...overrides} />
    </QueryClientProvider>,
  )
  return { onRowsChange }
}

beforeEach(() => {
  vi.mocked(fetchDoctypeSchema).mockResolvedValue({ doctype: { name: 'Product', fields: [] } } as never)
})

afterEach(() => {
  cleanup()
  vi.clearAllMocks()
})

describe('panel child rows editor', () => {
  it('edits a number cell in place and reports the rows', () => {
    const { onRowsChange } = renderRows()
    fireEvent.change(screen.getByRole('textbox', { name: 'Qty of Unga 2 kg' }), { target: { value: '12' } })
    expect(onRowsChange).toHaveBeenCalledWith('items', [expect.objectContaining({ product: 'Unga 2 kg', qty: 12 })])
  })

  it('keeps linked and computed columns as text, not inputs', () => {
    renderRows()
    expect(screen.queryByRole('textbox', { name: /Unit price/ })).toBeNull()
    expect(screen.getByText('KES 230')).toBeTruthy()
  })

  it('removes a row from its own remove button', () => {
    const { onRowsChange } = renderRows()
    fireEvent.click(screen.getByRole('button', { name: 'Remove Unga 2 kg' }))
    expect(onRowsChange).toHaveBeenCalledWith('items', [])
  })

  it('adds a row from the picker with qty 1 and the linked price filled from the record', async () => {
    vi.mocked(fetchList).mockResolvedValue({ data: [{ name: 'Milk 500 ml', selling_price: 65 }] } as never)
    vi.mocked(fetchDocument).mockResolvedValue({ name: 'Milk 500 ml', selling_price: 65 } as never)
    const { onRowsChange } = renderRows()
    const picker = screen.getByRole('combobox', { name: 'Add a product' })
    expect(picker.getAttribute('placeholder')).toBe('Add a product: type a name or scan')
    fireEvent.change(picker, { target: { value: 'mil' } })
    fireEvent.click(await screen.findByRole('option', { name: /Milk 500 ml/ }))
    await waitFor(() => expect(onRowsChange).toHaveBeenCalledTimes(1))
    expect(onRowsChange).toHaveBeenLastCalledWith('items', [
      expect.objectContaining({ product: 'Unga 2 kg' }),
      expect.objectContaining({ product: 'Milk 500 ml', qty: 1, unit_price: 65 }),
    ])
  })

  it('Enter picks the first match', async () => {
    vi.mocked(fetchList).mockResolvedValue({ data: [{ name: 'Milk 500 ml', selling_price: 65 }] } as never)
    vi.mocked(fetchDocument).mockResolvedValue({ name: 'Milk 500 ml', selling_price: 65 } as never)
    const { onRowsChange } = renderRows()
    const picker = screen.getByRole('combobox', { name: 'Add a product' })
    fireEvent.change(picker, { target: { value: 'mil' } })
    await screen.findByRole('option', { name: /Milk 500 ml/ })
    fireEvent.keyDown(picker, { key: 'Enter' })
    await waitFor(() => expect(onRowsChange).toHaveBeenCalledTimes(1))
    expect(onRowsChange).toHaveBeenLastCalledWith('items', expect.arrayContaining([expect.objectContaining({ product: 'Milk 500 ml' })]))
  })

  it('shows the field error under the table', () => {
    renderRows({ error: 'Add at least one item row.' })
    expect(screen.getByRole('alert').textContent).toBe('Add at least one item row.')
  })
})

describe('panel attachment drop target', () => {
  const RECEIPT = makeField('receipt', 'Attach', { label: 'Receipt' })

  it('uploads a chosen file and reports its path', async () => {
    vi.mocked(uploadFileWithProgress).mockResolvedValue({ path: '/files/receipt-0425.pdf' } as never)
    const onChange = vi.fn()
    const { container } = render(<PanelAttachmentDrop field={RECEIPT} onChange={onChange} />)
    const input = container.querySelector('input[type="file"]') as HTMLInputElement
    fireEvent.change(input, { target: { files: [new File(['%PDF'], 'receipt-0425.pdf', { type: 'application/pdf' })] } })
    await waitFor(() => expect(onChange).toHaveBeenCalledWith('receipt', '/files/receipt-0425.pdf'))
    expect(await screen.findByText('Attached')).toBeTruthy()
  })

  it('rejects a file the field does not accept and uploads nothing', async () => {
    const onChange = vi.fn()
    const picky = makeField('receipt', 'Attach', { label: 'Receipt', accept: '.pdf' })
    const { container } = render(<PanelAttachmentDrop field={picky} onChange={onChange} />)
    const input = container.querySelector('input[type="file"]') as HTMLInputElement
    fireEvent.change(input, { target: { files: [new File(['x'], 'photo.png', { type: 'image/png' })] } })
    expect(await screen.findByText('Please choose a file in one of these formats: .pdf.')).toBeTruthy()
    expect(uploadFileWithProgress).not.toHaveBeenCalled()
    expect(onChange).not.toHaveBeenCalled()
  })

  it('names the attach action in the dashed target', () => {
    render(<PanelAttachmentDrop field={RECEIPT} onChange={vi.fn()} />)
    expect(screen.getAllByText('Attach files').length).toBeGreaterThan(0)
  })

  it('shows the stored file as a chip beside the target, with no remove control', () => {
    render(<PanelAttachmentDrop field={RECEIPT} value="/files/receipt-0425.pdf" onChange={vi.fn()} />)
    expect(screen.getByText('receipt-0425.pdf')).toBeTruthy()
    expect(screen.getByText('PDF')).toBeTruthy()
    expect(screen.queryByRole('button', { name: /remove/i })).toBeNull()
    expect(screen.getAllByText('Attach files').length).toBeGreaterThan(0)
  })

  it('takes one file: the input has no multiple, and only the first dropped file is uploaded', async () => {
    vi.mocked(uploadFileWithProgress).mockReset()
    vi.mocked(uploadFileWithProgress).mockResolvedValue({ path: '/files/a.pdf' } as never)
    const onChange = vi.fn()
    const { container } = render(<PanelAttachmentDrop field={RECEIPT} onChange={onChange} />)
    const input = container.querySelector('input[type="file"]') as HTMLInputElement
    expect(input.hasAttribute('multiple')).toBe(false)
    fireEvent.change(input, { target: { files: [new File(['a'], 'a.pdf', { type: 'application/pdf' }), new File(['b'], 'b.pdf', { type: 'application/pdf' })] } })
    await waitFor(() => expect(onChange).toHaveBeenCalledWith('receipt', '/files/a.pdf'))
    expect(uploadFileWithProgress).toHaveBeenCalledTimes(1)
    expect(uploadFileWithProgress).toHaveBeenCalledWith(expect.objectContaining({ name: 'a.pdf' }), 'Attach', expect.any(Function), expect.anything(), undefined)
    expect(await screen.findByText('Only one file goes in this field.')).toBeTruthy()
  })
})
