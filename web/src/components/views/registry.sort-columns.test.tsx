// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { makeField } from '@/lib/published-form'
import { useUIStore } from '@/lib/ui-store'
import type { Field } from '@/types/undakit'
import { resolveComponentEntry } from './registry'
import { requestRecordCreate } from './record-create'
import { reorderColumns } from './record-columns'
import { pickOption } from '@/test/select-field'

vi.mock('@/lib/api/client', () => ({ api: { get: vi.fn().mockResolvedValue({ data: [] }), post: vi.fn(), forBusinessScope: vi.fn() } }))

const FIELDS: Field[] = [
  makeField('register_name', 'Data', { label: 'Register Name' }),
  makeField('group', 'Select', { label: 'Group', options: 'Retail\nWholesale' }),
  makeField('amount', 'Currency', { label: 'Amount' }),
]
const ROWS = [
  { name: 'REG-1', register_name: 'Front', group: 'Retail', amount: 5, _version: '1' },
  { name: 'REG-2', register_name: 'Back', group: 'Wholesale', amount: 9, _version: '1' },
]

function renderTable({ orderBy, onAction = vi.fn(), fields = FIELDS }: { orderBy?: string; onAction?: (actionId: string, context: Record<string, unknown>) => void; fields?: Field[] } = {}) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  client.setQueryData(['doctype', 'Register'], { doctype: { name: 'Register', title_field: 'register_name', fields }, permissions: { create: true, write: true, delete: true } })
  client.setQueryData(['site-settings'], { currency: 'KES', currency_precision: 2 })
  const Table = resolveComponentEntry('record_table')!.component
  render(<QueryClientProvider client={client}>
    <Table
      config={{ id: 't', type: 'record_table', region: 'main', position: 0, label: 'Registers', source_doctype: 'Register', desktop_columns: ['register_name', 'group', 'amount'] }}
      data={{ data: ROWS, meta: { total: 2, limit: 10, page: 1, server_filtered: true } }}
      searchValue=""
      orderBy={orderBy}
      onAction={onAction}
    />
  </QueryClientProvider>)
  return onAction
}

function headerNames() {
  return screen.getAllByRole('columnheader').map((header) => header.textContent?.trim() ?? '')
}

afterEach(() => {
  cleanup()
  vi.clearAllMocks()
  useUIStore.setState({ columnStates: {}, filterStates: {} })
  window.localStorage.clear()
})

describe('sort panel', () => {
  it('names the sort on the button and opens a panel with the level rows', () => {
    renderTable({ orderBy: 'amount DESC' })
    fireEvent.click(screen.getByRole('button', { name: 'Sort: Amount' }))
    const panel = screen.getByRole('dialog', { name: 'Sort' })
    expect(within(panel).getByText('Sort by')).toBeTruthy()
    expect(within(panel).getByRole('combobox', { name: 'Sort field' }).textContent).toBe('Amount')
    expect(within(panel).getByRole('combobox', { name: 'Direction' }).textContent).toBe('High to low')
    expect(within(panel).getByRole('button', { name: 'Then by' })).toBeTruthy()
  })

  it('changing the direction sends the list order at once', () => {
    const onAction = renderTable({ orderBy: 'register_name ASC' })
    fireEvent.click(screen.getByRole('button', { name: 'Sort: Register Name' }))
    pickOption('Direction', 'Z to A')
    expect(onAction).toHaveBeenLastCalledWith('sort', { orderBy: 'register_name DESC' })
  })

  it('adds a second level with Then by and removes levels', () => {
    const onAction = renderTable({ orderBy: 'register_name ASC' })
    fireEvent.click(screen.getByRole('button', { name: 'Sort: Register Name' }))
    fireEvent.click(screen.getByRole('button', { name: 'Then by' }))
    expect(onAction).toHaveBeenLastCalledWith('sort', { orderBy: 'register_name ASC, group ASC' })
    cleanup()
    const removing = renderTable({ orderBy: 'register_name ASC, group ASC' })
    fireEvent.click(screen.getByRole('button', { name: 'Sorted by 2' }))
    fireEvent.click(screen.getAllByRole('button', { name: 'Remove this sort' })[0])
    expect(removing).toHaveBeenLastCalledWith('sort', { orderBy: 'group ASC' })
  })

  it('a list with no sort adds its first level with Then by, and every row keeps a field', () => {
    const onAction = renderTable()
    fireEvent.click(screen.getByRole('button', { name: 'Sort' }))
    expect(within(screen.getByRole('dialog', { name: 'Sort' })).queryByRole('option', { name: 'None' })).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Then by' }))
    expect(onAction).toHaveBeenLastCalledWith('sort', { orderBy: 'register_name ASC' })
  })

  it('footer says how many levels fit and hides the second sentence on phones', () => {
    renderTable({ orderBy: 'register_name ASC' })
    fireEvent.click(screen.getByRole('button', { name: 'Sort: Register Name' }))
    const panel = screen.getByRole('dialog', { name: 'Sort' })
    expect(panel.textContent).toContain('Up to 3. Shift-click a column header to add it.')
    expect(within(panel).getByText('Shift-click a column header to add it.').className).toContain('@max-[760px]/ws:hidden')
    expect(within(panel).getByRole('button', { name: 'Done' })).toBeTruthy()
  })

  it('Then by leaves the footer at three levels, and Done closes the panel', () => {
    renderTable({ orderBy: 'register_name ASC, group ASC, amount DESC' })
    fireEvent.click(screen.getByRole('button', { name: 'Sorted by 3' }))
    const panel = screen.getByRole('dialog', { name: 'Sort' })
    expect(within(panel).queryByRole('button', { name: 'Then by' })).toBeNull()
    fireEvent.click(within(panel).getByRole('button', { name: 'Done' }))
    expect(screen.queryByRole('dialog', { name: 'Sort' })).toBeNull()
  })

  it('header arrows reflect the levels, numbered when there are several', () => {
    renderTable({ orderBy: 'group ASC, amount DESC' })
    const groupHeader = screen.getByRole('columnheader', { name: /Group/ })
    expect(groupHeader.getAttribute('aria-sort')).toBe('ascending')
    expect(groupHeader.textContent).toContain('↑1')
    expect(screen.getByRole('columnheader', { name: /Amount/ }).textContent).toContain('↓2')
    expect(screen.getByRole('columnheader', { name: /Register Name/ }).getAttribute('aria-sort')).toBeNull()
  })
})

describe('column chooser', () => {
  it('hides, reorders, resets and remembers columns; the title column stays fixed', () => {
    renderTable()
    expect(headerNames()).toEqual(['', 'Register Name', 'Group', 'Amount'])
    const openButton = screen.getByRole('button', { name: /^Columns/ })
    expect(within(openButton).getByText('3 of 3')).toBeTruthy()

    fireEvent.click(openButton)
    const dialog = screen.getByRole('dialog', { name: 'Columns' })
    expect(within(dialog).queryByRole('checkbox', { name: 'Register Name' })).toBeNull()
    expect(within(dialog).getByText('Always shown')).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Move Register Name up' })).toHaveProperty('disabled', true)
    expect(screen.getByRole('button', { name: 'Move Register Name down' })).toHaveProperty('disabled', true)

    fireEvent.click(within(dialog).getByRole('checkbox', { name: 'Group' }))
    expect(within(openButton).getByText('2 of 3')).toBeTruthy()
    expect(headerNames()).toEqual(['', 'Register Name', 'Amount'])
    expect(useUIStore.getState().columnStates.Register).toEqual({ hidden: ['group'], order: ['register_name', 'group', 'amount'] })

    fireEvent.click(screen.getByRole('button', { name: 'Move Amount up' }))
    expect(screen.getByRole('button', { name: 'Move Amount up' })).toHaveProperty('disabled', true)
    fireEvent.click(within(dialog).getByRole('checkbox', { name: 'Group' }))
    expect(headerNames()).toEqual(['', 'Register Name', 'Amount', 'Group'])

    fireEvent.click(within(dialog).getByRole('button', { name: 'Reset' }))
    expect(within(openButton).getByText('3 of 3')).toBeTruthy()
    expect(headerNames()).toEqual(['', 'Register Name', 'Group', 'Amount'])
    expect(useUIStore.getState().columnStates.Register).toEqual({ hidden: [], order: [] })
  })

  it('closes on Escape and on the Columns button', () => {
    renderTable()
    fireEvent.click(screen.getByRole('button', { name: /^Columns/ }))
    fireEvent.keyDown(screen.getByRole('dialog', { name: 'Columns' }), { key: 'Escape' })
    expect(screen.queryByRole('dialog', { name: 'Columns' })).toBeNull()

    fireEvent.click(screen.getByRole('button', { name: /^Columns/ }))
    expect(screen.getByRole('dialog', { name: 'Columns' })).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: /^Columns/ }))
    expect(screen.queryByRole('dialog', { name: 'Columns' })).toBeNull()
  })
})

describe('column chooser rows', () => {
  function rowsOf(dialog: HTMLElement) {
    const rows = Array.from(dialog.querySelectorAll<HTMLLIElement>('li'))
    rows.forEach((row, index) => vi.spyOn(row, 'getBoundingClientRect').mockReturnValue({ top: index * 40, bottom: index * 40 + 40, height: 40, left: 0, right: 0, width: 0, x: 0, y: index * 40, toJSON: () => ({}) }))
    return rows
  }

  it('drags a row by its handle to a new place, never above the title column', () => {
    renderTable()
    fireEvent.click(screen.getByRole('button', { name: /^Columns/ }))
    const rows = rowsOf(screen.getByRole('dialog', { name: 'Columns' }))
    const amountHandle = rows[2].firstElementChild as HTMLElement
    fireEvent.pointerDown(amountHandle, { clientY: 85, pointerId: 1 })
    fireEvent.pointerMove(amountHandle, { clientY: 10, pointerId: 1 })
    fireEvent.pointerUp(amountHandle, { clientY: 10, pointerId: 1 })
    expect(headerNames()).toEqual(['', 'Register Name', 'Amount', 'Group'])
    expect(useUIStore.getState().columnStates.Register).toEqual({ hidden: [], order: ['register_name', 'amount', 'group'] })
  })

  it('the title row has no checkbox, and the phone title and note name the cards', () => {
    renderTable()
    fireEvent.click(screen.getByRole('button', { name: /^Columns/ }))
    const dialog = screen.getByRole('dialog', { name: 'Columns' })
    expect(dialog.textContent).toContain('Show on each card')
    expect(dialog.textContent).toContain('Cards show the name, the first 2 details you tick and the amount.')
    expect(within(dialog).getByRole('checkbox', { name: 'Group' })).toBeTruthy()
    expect(within(dialog).getByRole('button', { name: 'Done' })).toBeTruthy()
  })
})

describe('reorderColumns', () => {
  it.each([
    ['moves a column down', ['t', 'a', 'b', 'c'], 1, 3, ['t', 'b', 'c', 'a']],
    ['moves a column up', ['t', 'a', 'b', 'c'], 3, 1, ['t', 'c', 'a', 'b']],
    ['clamps a move above the title to the first movable place', ['t', 'a', 'b'], 2, 0, ['t', 'b', 'a']],
    ['leaves the title column in place', ['t', 'a', 'b'], 0, 2, ['t', 'a', 'b']],
    ['leaves the order alone for a move onto itself', ['t', 'a', 'b'], 1, 1, ['t', 'a', 'b']],
  ])('%s', (_name, columns, from, to, expected) => {
    expect(reorderColumns(columns, from, to, 't')).toEqual(expected)
  })
})

describe('hidden columns only hide', () => {
  function hideGroup() {
    renderTable()
    fireEvent.click(screen.getByRole('button', { name: /^Columns/ }))
    fireEvent.click(within(screen.getByRole('dialog', { name: 'Columns' })).getByRole('checkbox', { name: 'Group' }))
    fireEvent.keyDown(screen.getByRole('dialog', { name: 'Columns' }), { key: 'Escape' })
    expect(headerNames()).toEqual(['', 'Register Name', 'Amount'])
  }

  it('the filter builder still offers the hidden column', () => {
    hideGroup()
    fireEvent.click(screen.getByRole('button', { name: 'Filter' }))
    fireEvent.click(screen.getByRole('combobox', { name: 'Field' }))
    expect(screen.getByRole('option', { name: 'Group' })).toBeTruthy()
  })

  it('CSV export keeps the hidden column', async () => {
    const createObjectURL = vi.fn<(blob: Blob) => string>(() => 'blob:export')
    Object.defineProperty(URL, 'createObjectURL', { configurable: true, value: createObjectURL })
    Object.defineProperty(URL, 'revokeObjectURL', { configurable: true, value: vi.fn() })
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => undefined)
    hideGroup()
    fireEvent.click(screen.getAllByRole('checkbox', { name: 'Select Front' })[0])
    fireEvent.click(screen.getByRole('button', { name: 'Export' }))
    const blob = createObjectURL.mock.calls[0][0]
    const csv = await blob.text()
    expect(csv.split('\r\n')[0]).toBe('"Register Name","Group","Amount"')
    expect(csv).toContain('"Front","Retail","5"')
    vi.restoreAllMocks()
  })

  it('quick entry keeps a hidden required field as an input', () => {
    renderTable({ fields: FIELDS.map((field) => (field.fieldname === 'group' ? { ...field, reqd: true } : field)) })
    fireEvent.click(screen.getByRole('button', { name: /^Columns/ }))
    fireEvent.click(within(screen.getByRole('dialog', { name: 'Columns' })).getByRole('checkbox', { name: 'Group' }))
    fireEvent.keyDown(screen.getByRole('dialog', { name: 'Columns' }), { key: 'Escape' })
    act(() => requestRecordCreate('Register'))
    expect(screen.getByRole('combobox', { name: 'Group, required' })).toBeTruthy()
  })
})

describe('columns popover placement', () => {
  it('is the library Popover, a bottom sheet on phones', () => {
    window.innerWidth = 390
    try {
      renderTable()
      fireEvent.click(screen.getByRole('button', { name: /^Columns/ }))
      const classes = screen.getByRole('dialog', { name: 'Columns' }).className.split(/\s+/u)
      expect(classes).toEqual(expect.arrayContaining(['fixed', 'bottom-0', 'rounded-t-[20px]']))
    } finally {
      window.innerWidth = 1024
    }
  })
})
