// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { makeField } from '@/lib/published-form'
import type { Field } from '@/types/undakit'
import { resolveComponentEntry, selectPhoneRowColumns } from './registry'

vi.mock('@/lib/api/client', () => ({ api: { get: vi.fn().mockResolvedValue({ data: [] }), post: vi.fn(), forBusinessScope: vi.fn() } }))

const FIELDS: Field[] = [
  makeField('register_name', 'Data', { label: 'Register Name' }),
  makeField('phone', 'Data', { label: 'Phone' }),
  makeField('group', 'Data', { label: 'Group' }),
  makeField('amount', 'Currency', { label: 'Amount' }),
  makeField('status', 'Select', { label: 'Status', options: 'Open\nClosed' }),
]
const ROWS = [
  { name: 'REG-1', register_name: 'Grace Wanjiku', phone: '0712', group: 'Retail', amount: 2728, status: 'Open', _version: '1' },
  { name: 'REG-2', register_name: 'Peter Mwangi', phone: '0722', group: 'Wholesale', amount: 0, _version: '1' },
]

function expectClasses(element: HTMLElement, classes: string) {
  for (const name of classes.split(' ')) expect(element.className.split(/\s+/u)).toContain(name)
}

const DEFAULT_COLUMNS = ['register_name', 'phone', 'group', 'amount']

function renderList(columns: string[] = DEFAULT_COLUMNS, mobileColumns?: string[]) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  client.setQueryData(['doctype', 'Register'], { doctype: { name: 'Register', title_field: 'register_name', fields: FIELDS }, permissions: { create: true, write: true, delete: true } })
  client.setQueryData(['site-settings'], { currency: 'KES', currency_precision: 2 })
  const Table = resolveComponentEntry('record_table')!.component
  render(<QueryClientProvider client={client}>
    <Table
      config={{ id: 't', type: 'record_table', region: 'main', position: 0, label: 'Registers', source_doctype: 'Register', desktop_columns: columns, mobile_columns: mobileColumns }}
      data={{ data: ROWS, meta: { total: 2, limit: 10, page: 1, server_filtered: true } }}
      searchValue=""
      onAction={vi.fn()}
    />
  </QueryClientProvider>)
}

afterEach(() => {
  cleanup()
  vi.clearAllMocks()
})

describe('phone list', () => {
  it('lists each record as a row: title, the next two values, the first amount, and a chevron', () => {
    renderList()
    const list = screen.getByRole('list', { name: 'Registers list' })
    expectClasses(list, 'rounded-[14px] overflow-hidden')
    const rows = within(list).getAllByRole('listitem')
    expect(rows).toHaveLength(2)
    expectClasses(within(rows[0]).getByText('Grace Wanjiku'), 'block truncate text-base font-semibold')
    expectClasses(within(rows[0]).getByText('0712, Retail'), 'block truncate text-sm text-ws-ink-3')
    expectClasses(within(rows[0]).getByText(/2,728/), 'text-[15px] font-semibold tabular-nums text-ws-ink')
    expect(within(rows[0]).queryByText('Open')).toBeNull()
    expectClasses(rows[0], 'flex items-center gap-2.5 min-h-[60px] border-b border-ws-line-faint py-2.5 pl-2.5 pr-3.5')
  })

  it('shows the status pill only when the status column is visible', () => {
    renderList(['register_name', 'phone', 'group', 'status', 'amount'])
    const rows = within(screen.getByRole('list', { name: 'Registers list' })).getAllByRole('listitem')
    expect(within(rows[0]).getByText('Open')).toBeTruthy()
    expect(within(rows[0]).getByText('0712, Retail')).toBeTruthy()
  })

  it('takes its values from the visible columns only', () => {
    renderList(['register_name', 'phone', 'group'])
    const rows = within(screen.getByRole('list', { name: 'Registers list' })).getAllByRole('listitem')
    expect(within(rows[0]).getByText('0712, Retail')).toBeTruthy()
    expect(rows[0].textContent).not.toContain('2,728')
  })

  it('takes the title, sub line and right-hand value from mobile_columns in order when it is set', () => {
    renderList(DEFAULT_COLUMNS, ['group', 'register_name', 'amount'])
    const rows = within(screen.getByRole('list', { name: 'Registers list' })).getAllByRole('listitem')
    expectClasses(within(rows[0]).getByText('Retail'), 'block truncate text-base font-semibold')
    expectClasses(within(rows[0]).getByText('Grace Wanjiku'), 'block truncate text-sm text-ws-ink-3')
    expectClasses(within(rows[0]).getByText(/2,728/), 'text-[15px] font-semibold tabular-nums text-ws-ink')
    expect(rows[0].textContent).not.toContain('0712')
  })

  it('drops configured mobile_columns that are hidden', () => {
    renderList(['register_name', 'phone', 'group'], ['group', 'amount', 'register_name'])
    const rows = within(screen.getByRole('list', { name: 'Registers list' })).getAllByRole('listitem')
    expect(within(rows[0]).getByText('Retail')).toBeTruthy()
    expect(within(rows[0]).getByText('Grace Wanjiku')).toBeTruthy()
    expect(rows[0].textContent).not.toContain('2,728')
  })

  it('tapping a row opens the record', () => {
    renderList()
    fireEvent.click(within(screen.getByRole('list', { name: 'Registers list' })).getAllByRole('listitem')[1])
    expect(screen.getByRole('dialog')).toBeTruthy()
  })

  it.each([
    ['unset: title is kept, sub is the next two visible columns', undefined, ['register_name', 'phone', 'group', 'amount'], 'register_name', ['phone', 'group'], 'amount'],
    ['unset: first visible numeric column is the value', undefined, ['register_name', 'group', 'amount', 'phone'], 'register_name', ['group', 'amount'], 'amount'],
    ['set: order is title, sub, value', ['phone', 'register_name', 'amount'], ['register_name', 'phone', 'group', 'amount'], 'phone', ['register_name'], 'amount'],
    ['set: value is the first numeric column, not index 2', ['phone', 'amount', 'group'], ['register_name', 'phone', 'group', 'amount'], 'phone', ['group'], 'amount'],
    ['set: no numeric column leaves the value empty', ['group', 'register_name', 'phone'], ['register_name', 'phone', 'group'], 'group', ['register_name', 'phone'], undefined],
    ['set: missing parts are omitted', ['group'], ['register_name', 'group'], 'group', [], undefined],
  ])('selectPhoneRowColumns: %s', (_name, configured, visible, title, sub, value) => {
    const isNumeric = (column: string) => column === 'amount'
    expect(selectPhoneRowColumns(configured, visible, 'register_name', isNumeric)).toEqual({ title, sub, value })
  })

  it('the key hint sentence stays on phones-and-up for every pointer; only its key caps hide on touch', () => {
    renderList()
    const sentence = screen.getByText(/Double-click a cell to edit/)
    expectClasses(sentence, 'hidden flex-wrap items-center gap-1 @min-[761px]/ws:flex touch:!hidden')
    expect(sentence.className).not.toContain('[@media(hover:none)]:hidden')
    for (const key of Array.from(sentence.querySelectorAll('kbd'))) expectClasses(key, 'font-mono')
  })

  it('card rows use normal line height and a dot-less status pill', () => {
    renderList(['register_name', 'phone', 'group', 'status', 'amount'])
    const rows = within(screen.getByRole('list', { name: 'Registers list' })).getAllByRole('listitem')
    expectClasses(rows[0], 'min-h-[60px] pr-3.5 py-2.5 leading-[normal]')
    expectClasses(within(rows[0]).getByText('Grace Wanjiku'), 'leading-[normal]')
    expectClasses(within(rows[0]).getByText('0712, Retail'), 'leading-[normal]')
    const pill = within(rows[0]).getByText('Open')
    expectClasses(pill, 'h-5 px-[7px]')
    expect(pill.querySelector('.size-1\\.5')).toBeNull()
  })

  it('the empty save-status wrapper takes no toolbar space on phones', () => {
    renderList()
    const sortButton = screen.getByRole('button', { name: /^Sort|^Sorted by/ })
    // The save-status wrapper is the toolbar's right-aligned group (ml-auto).
    expect(sortButton).toBeTruthy()
    const wrapper = sortButton.closest('.undakit-record-table')!.querySelector<HTMLElement>('.ml-auto')!
    expectClasses(wrapper, 'ml-auto flex items-center gap-2 empty:hidden')
    expect(wrapper.matches(':empty')).toBe(true)
  })

  it.each([
    ['search takes the full width', () => screen.getByRole('searchbox'), '@max-[760px]/ws:flex-[1_1_100%]'],
    ['sort shows as an icon on phones', () => screen.getByRole('button', { name: /^Sort|^Sorted by/ }).querySelector('span'), '@max-[760px]/ws:hidden'],
    ['sort is a 44 px icon tool on phones', () => screen.getByRole('button', { name: /^Sort|^Sorted by/ }), '@max-[760px]/ws:size-11'],
    ['columns is a 44 px icon tool on phones', () => screen.getByTitle('Choose columns'), '@max-[760px]/ws:size-11'],
    ['columns is named for what it does on phones', () => screen.getByTitle('Choose columns'), 'aria-label:Columns: choose what each row shows'],
    ['the phone filter button is sticky and first in the strip', () => screen.getByRole('button', { name: /Filter/ }), '@max-[760px]/ws:order-[-2]'],
    ['the phone filter button is 44 px', () => screen.getByRole('button', { name: /Filter/ }), '@max-[760px]/ws:h-11'],
    ['the filter strip scrolls sideways on phones', () => screen.getByRole('button', { name: /Filter/ }).closest('[class*="overflow-x-auto"]') as HTMLElement, '@max-[760px]/ws:overflow-x-auto'],
    ['the density control is hidden on phones', () => screen.getByRole('radiogroup', { name: 'Row density' }), '@max-[760px]/ws:hidden'],
  ])('phone toolbar: %s', (_name, element, expected) => {
    renderList()
    const target = element()
    expect(target).toBeTruthy()
    if (expected.startsWith('aria-label:')) {
      expect(target?.getAttribute('aria-label')).toBe(expected.slice('aria-label:'.length))
      return
    }
    expect((target?.closest('label') ?? target)?.className.split(/\s+/u)).toContain(expected)
  })
})

describe('full table on touch phones', () => {
  function stubTouchPhone(on: boolean, screenWidth = 390) {
    vi.stubGlobal('matchMedia', (query: string) => ({ matches: on && query === '(pointer: coarse)', addEventListener() {}, removeEventListener() {} }))
    Object.defineProperty(window.screen, 'width', { value: screenWidth, configurable: true })
  }
  afterEach(() => {
    vi.unstubAllGlobals()
    window.localStorage.clear()
    Object.defineProperty(window.screen, 'width', { value: 0, configurable: true })
  })

  it('offers "Show full table" on a touch phone only, with a 44 px target', () => {
    stubTouchPhone(true)
    renderList()
    const link = screen.getByRole('button', { name: 'Show full table' })
    expectClasses(link, 'min-h-11 px-3 text-[13px] font-semibold')
  })

  it('does not offer it with a mouse, or on a touch tablet', () => {
    stubTouchPhone(false)
    renderList()
    expect(screen.queryByRole('button', { name: 'Show full table' })).toBeNull()
    cleanup()
    stubTouchPhone(true, 900)
    renderList()
    expect(screen.queryByRole('button', { name: 'Show full table' })).toBeNull()
  })

  it('switches to the table, remembers it on this device, and switches back', () => {
    stubTouchPhone(true)
    renderList()
    const section = screen.getByRole('list', { name: 'Registers list' }).closest('section') as HTMLElement
    expect(section.hasAttribute('data-phone-table')).toBe(false)
    fireEvent.click(screen.getByRole('button', { name: 'Show full table' }))
    expect(section.hasAttribute('data-phone-table')).toBe(true)
    expect(window.localStorage.getItem('ws-phone-table')).toBe('1')
    expectClasses(screen.getByRole('list', { name: 'Registers list' }), '[[data-phone-table]_&]:hidden')
    // Table text stays at 14 px (text-sm), above the 13 px floor for touch phones.
    expectClasses(screen.getByRole('table'), 'text-sm')
    expectClasses(screen.getByRole('table').parentElement!, '[[data-phone-table]_&]:block')
    fireEvent.click(screen.getByRole('button', { name: 'Back to phone view' }))
    expect(section.hasAttribute('data-phone-table')).toBe(false)
    expect(window.localStorage.getItem('ws-phone-table')).toBe('0')
  })

  it('starts as the full table when this device chose it before', () => {
    window.localStorage.setItem('ws-phone-table', '1')
    stubTouchPhone(true)
    renderList()
    expect(screen.getByRole('button', { name: 'Back to phone view' })).toBeTruthy()
    expect(document.querySelector('[data-phone-table]')).not.toBeNull()
  })

  it('ignores the saved choice when the device is not a touch phone', () => {
    window.localStorage.setItem('ws-phone-table', '1')
    stubTouchPhone(false)
    renderList()
    expect(document.querySelector('[data-phone-table]')).toBeNull()
  })
})
