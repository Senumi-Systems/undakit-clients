// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { makeField } from '@/lib/published-form'
import type { DocType, Workflow } from '@/types/undakit'
import { RecordDetails, type RecordDetailsProps } from './RecordDetails'

const api = vi.hoisted(() => ({ fetchList: vi.fn(), schema: vi.fn(), users: vi.fn() }))
vi.mock('@/lib/api/resources', () => ({ fetchList: api.fetchList }))
vi.mock('@/lib/api/system', () => ({ fetchDoctypeSchema: api.schema, fetchUserDirectoryByNames: api.users }))

const WORKFLOW: Workflow = {
  state_field: 'status',
  states: [
    { state: 'Draft', doc_status: 0, allow_edit: 'all', style: 'default' },
    { state: 'Submitted', doc_status: 1, allow_edit: 'all', style: 'info' },
    { state: 'Paid', doc_status: 1, allow_edit: 'all', style: 'success' },
  ],
  transitions: [],
}

const DOCTYPE = {
  name: 'Sale',
  title_field: 'ref',
  fields: [
    makeField('ref', 'Data', { label: 'Reference' }),
    makeField('customer', 'Link', { label: 'Customer', options: 'Customer' }),
    makeField('status', 'Select', { label: 'Status', options: 'Draft\nSubmitted\nPaid' }),
    makeField('stage', 'Select', { label: 'Stage', options: 'Draft\nSubmitted\nPaid' }),
    makeField('total', 'Currency', { label: 'Total', reqd: true }),
    makeField('note', 'Text', { label: 'Note' }),
  ],
} as unknown as DocType

function renderDetails(overrides: Partial<RecordDetailsProps> = {}) {
  const handlers = { onChange: vi.fn(), onRowsChange: vi.fn() }
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  client.setQueryData(['site-settings'], { currency: 'KES', currency_precision: 2 })
  render(<QueryClientProvider client={client}><RecordDetails doctype={DOCTYPE} values={{ customer: 'Grace', status: 'Submitted', stage: 'Paid', total: 2500 }} editing={false} currency="KES" workflow={WORKFLOW} fieldErrors={{}} {...handlers} {...overrides} /></QueryClientProvider>)
  return handlers
}

afterEach(() => cleanup())

describe('record details view', () => {
  it('groups fields under the section heading with values, links and empty values', () => {
    renderDetails()
    expect(screen.getByRole('heading', { level: 3, name: 'Details' })).toBeTruthy()
    const link = screen.getByRole('link', { name: 'Grace' })
    expect(link.getAttribute('href')).toBe('/workspace/Customer?record=Grace')
    expect(screen.getByText('Not set')).toBeTruthy()
  })

  it('leaves the title and the status out of the body; the header shows them', () => {
    renderDetails()
    expect(screen.queryByText('Reference')).toBeNull()
    expect(screen.queryByText('Status')).toBeNull()
    expect(screen.queryByText('Submitted')).toBeNull()
    expect(screen.getByText('Customer')).toBeTruthy()
  })

  it('reads a select whose value is a workflow state as an inline pill, not full width', () => {
    renderDetails()
    const pill = screen.getByText('Paid').closest('span') as HTMLElement
    expect(pill.className).toContain('rounded-full')
    expect(pill.className).toContain('self-start')
  })

  it.each([
    { name: 'a required currency says (required) in edit mode', editing: true, expected: '(required)' },
    { name: 'a view-mode field shows no star', editing: false, expected: null },
  ])('$name', ({ editing, expected }) => {
    renderDetails({ editing })
    expect(screen.queryByText('(required)') ? '(required)' : null).toBe(expected)
  })
})

describe('record details read labels', () => {
  const doctype = {
    name: 'Customer',
    title_field: 'name',
    fields: [
      makeField('ref', 'Data', { label: 'Reference' }),
      makeField('units', 'Int', { label: 'Units', computed: 'SUM(sales.qty)' }),
    ],
  } as unknown as DocType

  it('draws the label in the library field label style, value in ink', () => {
    render(<RecordDetails doctype={doctype} values={{ ref: 'INV-7', units: 3 }} editing={false} currency="KES" fieldErrors={{}} onChange={vi.fn()} onRowsChange={vi.fn()} />)
    expect(screen.getByText('Reference').className).toContain('text-[13px] font-semibold text-ws-ink-2')
    expect(screen.getByText('INV-7').className).toContain('text-sm text-ws-ink')
  })

  it('marks a computed field with the fx icon and the word auto, titled with its formula', () => {
    render(<RecordDetails doctype={doctype} values={{ ref: 'INV-7', units: 3 }} editing={false} currency="KES" fieldErrors={{}} onChange={vi.fn()} onRowsChange={vi.fn()} />)
    const tag = screen.getByTitle('Worked out from SUM(sales.qty)')
    expect(tag.textContent).toBe('auto')
    expect(tag.className).toContain('bg-ws-surface-2')
    expect(tag.querySelector('svg')).toBeTruthy()
    expect(screen.getAllByText('auto')).toHaveLength(1)
  })
})

describe('record details edit', () => {
  it('shows short selects as chip radios that report the choice', () => {
    const { onChange } = renderDetails({ editing: true })
    const group = screen.getByRole('radiogroup', { name: 'Stage' })
    fireEvent.click(within(group).getByRole('radio', { name: 'Submitted' }))
    expect(onChange).toHaveBeenCalledWith('stage', 'Submitted')
    expect(within(group).getByRole('radio', { name: 'Paid' }).getAttribute('aria-checked')).toBe('true')
  })

  it('summarises field errors above the sections', () => {
    renderDetails({ editing: true, fieldErrors: { total: 'Must be 0 or more.' } })
    expect(screen.getAllByRole('alert').some((el) => el.textContent?.startsWith('Fix 1 thing to save.'))).toBe(true)
  })

  it('pluralises the error summary', () => {
    renderDetails({ editing: true, fieldErrors: { total: 'Must be 0 or more.', customer: 'Required.' } })
    expect(screen.getAllByRole('alert').some((el) => el.textContent?.startsWith('Fix 2 things to save.'))).toBe(true)
  })

  it('moves focus to the summary when errors appear, and each link focuses its field', () => {
    renderDetails({ editing: true, fieldErrors: { ref: 'Enter a reference.' } })
    const summary = screen.getByText('Fix 1 thing to save.').closest('[role="alert"]')
    expect(document.activeElement).toBe(summary?.parentElement)
    fireEvent.click(screen.getByRole('link', { name: 'Enter a reference.' }))
    expect(document.activeElement).toBe(document.getElementById('field-ref'))
  })
})

describe('record details tables, totals and attachments', () => {
  const LINES = makeField('items', 'Table', { label: 'Items', options: 'Sale Item' })
  const LINE_FIELDS = [
    makeField('product', 'Data', { label: 'Product' }),
    makeField('qty', 'Int', { label: 'Qty' }),
    makeField('line_total', 'Currency', { label: 'Amount', computed: 'qty * unit_price' }),
  ]
  const ITEMS_DOCTYPE = {
    name: 'Sale',
    fields: [
      makeField('items_break', 'Section Break', { label: 'Items' }),
      LINES,
      makeField('receipt', 'Attach', { label: 'Receipt' }),
      makeField('totals', 'Section Break', { label: 'Totals' }),
      makeField('discount', 'Currency', { label: 'Discount' }),
      makeField('subtotal', 'Currency', { label: 'Subtotal', computed: 'SUM(items.line_total)' }),
      makeField('total_amount', 'Currency', { label: 'Total Amount', computed: 'subtotal - discount' }),
      makeField('account', 'Section Break', { label: 'Account' }),
      makeField('paid_by', 'Select', { label: 'Paid by', options: 'Cash\nCredit' }),
    ],
  } as unknown as DocType
  const values = {
    items: [{ product: 'Unga 2 kg', qty: 40, line_total: 9200 }],
    subtotal: 15400,
    total_amount: 13860,
    discount: 1540,
    owes: 2728,
    receipt: '/files/2026/receipt-0425.pdf',
  }

  function renderItems(overrides: Partial<RecordDetailsProps> = {}) {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    render(<QueryClientProvider client={client}><RecordDetails doctype={ITEMS_DOCTYPE} values={values} editing={false} currency="KES" fieldErrors={{}} childFields={{ items: LINE_FIELDS }} onChange={vi.fn()} onRowsChange={vi.fn()} {...overrides} /></QueryClientProvider>)
  }

  it('draws child rows as a table with the list-view columns, numbers right-aligned', () => {
    renderItems()
    const table = screen.getByRole('table', { name: 'Items' })
    const headers = within(table).getAllByRole('columnheader').map((header) => header.textContent)
    expect(headers).toEqual(['Product', 'Qty', 'Amountƒx'])
    expect(within(table).getByRole('columnheader', { name: 'Qty' }).className).toContain('text-right')
    expect(within(table).getByRole('columnheader', { name: 'Product' }).className).toContain('text-left')
    expect(within(table).getByTitle('qty * unit_price')).toBeTruthy()
    expect(within(table).getByText('Unga 2 kg')).toBeTruthy()
  })

  it('shows a child row link as the linked record title, and the name until it loads', async () => {
    api.schema.mockResolvedValue({ doctype: { name: 'Product', title_field: 'product_name', fields: [] } })
    api.fetchList.mockResolvedValue({ data: [{ name: 'PROD-0001', product_name: 'Unga 2 kg' }], meta: { doctype: 'Product', total: 1 } })
    const linked = [makeField('product', 'Link', { label: 'Product', options: 'Product' }), makeField('qty', 'Int', { label: 'Qty' })]
    const rows = { items: [{ product: 'PROD-0001', qty: 2 }] }
    renderItems({ values: rows, childFields: { items: linked } })
    const table = screen.getByRole('table', { name: 'Items' })
    expect(within(table).getByText('PROD-0001')).toBeTruthy()
    expect(await within(table).findByText('Unga 2 kg')).toBeTruthy()
    expect(within(table).queryByText('PROD-0001')).toBeNull()
    expect(api.schema).toHaveBeenCalledWith('Product')
    expect(api.fetchList).toHaveBeenCalledWith('Product', expect.objectContaining({ fields: ['name', 'product_name'], filters: JSON.stringify([['name', 'in', ['PROD-0001']]])}))
  })

  it('shows a parent link as its record title and a user as their name', async () => {
    api.schema.mockResolvedValue({ doctype: { name: 'Till Session', title_field: 'reference', fields: [] } })
    api.fetchList.mockResolvedValue({ data: [{ name: 'TS-0004', reference: 'Morning till' }], meta: { doctype: 'Till Session', total: 1 } })
    api.users.mockResolvedValue([{ name: 'usr_9fedae', email: 'owner@example.com', full_name: 'Amina Otieno' }])
    const doctype = { name: 'Payment', fields: [
      makeField('till_session', 'Link', { label: 'Till session', options: 'Till Session' }),
      makeField('received_by', 'User', { label: 'Received by' }),
    ] } as unknown as DocType
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    render(<QueryClientProvider client={client}><RecordDetails doctype={doctype} values={{ till_session: 'TS-0004', received_by: 'usr_9fedae' }} editing={false} currency="KES" fieldErrors={{}} onChange={vi.fn()} onRowsChange={vi.fn()} /></QueryClientProvider>)
    expect(await screen.findByText('Morning till')).toBeTruthy()
    expect(await screen.findByText('Amina Otieno')).toBeTruthy()
    expect(screen.queryByText('usr_9fedae')).toBeNull()
  })

  it('keeps the name for a linked record with no title or that the user cannot read', async () => {
    api.schema.mockResolvedValue({ doctype: { name: 'Product', title_field: 'product_name', fields: [] } })
    api.fetchList.mockRejectedValue(new Error('forbidden'))
    const linked = [makeField('product', 'Link', { label: 'Product', options: 'Product' })]
    renderItems({ values: { items: [{ product: 'PROD-0002' }] }, childFields: { items: linked } })
    await waitFor(() => { expect(api.fetchList).toHaveBeenCalled() })
    expect(within(screen.getByRole('table', { name: 'Items' })).getByText('PROD-0002')).toBeTruthy()
  })

  it('shows the computed money fields as the totals block in the section that holds them, the last one bold', () => {
    renderItems()
    const block = screen.getByText('Subtotal').closest('section') as HTMLElement
    expect(block.getAttribute('aria-label')).toBe('Totals')
    const subtotal = screen.getByText('Subtotal').parentElement as HTMLElement
    expect(within(subtotal).getByText(/15,400/)).toBeTruthy()
    expect(subtotal.className).not.toContain('font-bold')
    const total = screen.getByText('Total Amount').parentElement as HTMLElement
    expect(total.className).toContain('font-bold')
    expect(within(total).getByText(/13,860/)).toBeTruthy()
  })

  it('keeps an editable money field as a normal field, not in the totals block', () => {
    renderItems()
    const discount = screen.getAllByText('Discount').find((node) => node.tagName === 'SPAN' && node.parentElement?.className.includes('flex-col')) as HTMLElement
    expect(discount.parentElement?.className).not.toContain('justify-between')
    expect(within(discount.parentElement as HTMLElement).getByText(/1,540/)).toBeTruthy()
  })

  it('reads money at the field precision and dates as the list table shows them', () => {
    const doctype = {
      name: 'Sale',
      title_field: 'ref',
      fields: [
        makeField('ref', 'Data', { label: 'Reference' }),
        makeField('unit_price', 'Currency', { label: 'Unit price', precision: 0 }),
        makeField('sold_on', 'Date', { label: 'Sold on' }),
      ],
    } as unknown as DocType
    render(<RecordDetails doctype={doctype} values={{ ref: 'S-1', unit_price: 9200, sold_on: '2025-01-03' }} editing={false} currency="KES" fieldErrors={{}} onChange={vi.fn()} onRowsChange={vi.fn()} />)
    expect(screen.getByText(/^KES\s9,200$/)).toBeTruthy()
    expect(screen.getByText('3 Jan 2025')).toBeTruthy()
  })

  it('reads a money field without its own precision at the site precision', () => {
    const doctype = {
      name: 'Customer',
      title_field: 'name',
      fields: [
        makeField('name', 'Data', { label: 'Name' }),
        makeField('credit_limit', 'Currency', { label: 'Credit limit' }),
        makeField('owes', 'Currency', { label: 'Owes' }),
      ],
    } as unknown as DocType
    const values = { name: 'Grace Wanjiku', credit_limit: 20000, owes: 2728.5 }
    render(<RecordDetails doctype={doctype} values={values} editing={false} currency="KES" currencyPrecision={0} fieldErrors={{}} onChange={vi.fn()} onRowsChange={vi.fn()} />)
    expect(screen.getByText(/^KES\s20,000$/)).toBeTruthy()
    expect(screen.getByText(/^KES\s2,729$/)).toBeTruthy()
    expect(screen.queryByText(/\.00$/)).toBeNull()
  })

  it('draws one heading for fields before the first Section Break and for a section with no label', () => {
    const doctype = {
      name: 'Sale',
      title_field: 'ref',
      fields: [
        makeField('ref', 'Data', { label: 'Reference' }),
        makeField('customer', 'Link', { label: 'Customer', options: 'Customer' }),
        makeField('later', 'Section Break', { label: '' }),
        makeField('note', 'Text', { label: 'Note' }),
      ],
    } as unknown as DocType
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    render(<QueryClientProvider client={client}><RecordDetails doctype={doctype} values={{ ref: 'S-1', customer: 'Grace', note: 'Hi' }} editing={false} currency="KES" fieldErrors={{}} onChange={vi.fn()} onRowsChange={vi.fn()} /></QueryClientProvider>)
    const headings = screen.getAllByRole('heading', { level: 3 })
    expect(headings.map((heading) => heading.textContent)).toEqual(['Details'])
    expect(screen.getByText('Customer')).toBeTruthy()
    expect(screen.getByText('Note')).toBeTruthy()
  })

  it('shows an attached file as a link named from its stored path', () => {
    renderItems()
    const file = screen.getByRole('link', { name: /receipt-0425\.pdf/ })
    expect(file.getAttribute('href')).toContain('receipt-0425.pdf')
    expect(file.getAttribute('target')).toBe('_blank')
    expect(screen.getByText('PDF')).toBeTruthy()
  })

  it('shows a table that has no row fields yet as loading, not an empty grid', () => {
    renderItems({ childFields: {} })
    expect(screen.getByRole('status').textContent).toBe('Loading items…')
    expect(screen.queryByRole('table')).toBeNull()
  })
})

describe('record details title', () => {
  it('leaves the title out of the view body, since the panel header shows it', () => {
    renderDetails()
    expect(screen.queryByText('Reference')).toBeNull()
  })

  it('shows the title as an editable field in edit mode', () => {
    renderDetails({ editing: true })
    expect(screen.getAllByText('Reference').length).toBeGreaterThan(0)
  })
})
