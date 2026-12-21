// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { makeField } from '@/lib/published-form'
import { useUIStore } from '@/lib/ui-store'
import { designIconPaths } from '@/components/ui/design-icons'
import type { Field } from '@/types/undakit'
import { resolveComponentEntry } from './registry'
import type { RecordTableSavedViews } from './record-table-saved-views'
import { RecordTableSavedViewsContext } from './record-table-saved-views'
import { clearAppRoots, stubAppWidth } from '@/test/app-root-width'
import { RecordPanelRouteContext, type RecordPanelRoute } from './record-panel-route'

vi.mock('@/lib/api/client', () => ({ api: { get: vi.fn().mockResolvedValue({ data: [] }), post: vi.fn(), forBusinessScope: vi.fn() } }))

const FIELDS: Field[] = [
  makeField('register_name', 'Data', { label: 'Register Name' }),
  makeField('capacity', 'Int', { label: 'Capacity' }),
]
const ROWS = [
  { name: 'REG-1', register_name: 'Front', capacity: 2 },
  { name: 'REG-2', register_name: 'Back', capacity: 4 },
]

type Permissions = { create?: boolean; write?: boolean; delete?: boolean }

function renderTable({ permissions = { create: true, write: true, delete: true }, saved, compact = false, recordRoute }: {
  permissions?: Permissions
  saved?: RecordTableSavedViews
  compact?: boolean
  recordRoute?: RecordPanelRoute
}) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  client.setQueryData(['doctype', 'Register'], { doctype: { name: 'Register', title_field: 'register_name', fields: FIELDS }, permissions })
  client.setQueryData(['site-settings'], { currency: 'KES', currency_precision: 2 })
  const Table = resolveComponentEntry('record_table')!.component
  const onAction = vi.fn()
  const table = (
    <Table
      config={{ id: 't', type: 'record_table', region: compact ? 'side' : 'main', position: 0, label: 'Registers', source_doctype: 'Register', desktop_columns: FIELDS.map((f) => f.fieldname) }}
      data={{ data: ROWS, meta: { total: 12, limit: 10, page: 1 } }}
      searchValue=""
      onAction={onAction}
    />
  )
  const withSaved = saved ? <RecordTableSavedViewsContext.Provider value={saved}>{table}</RecordTableSavedViewsContext.Provider> : table
  render(<QueryClientProvider client={client}>
    {recordRoute ? <RecordPanelRouteContext.Provider value={recordRoute}>{withSaved}</RecordPanelRouteContext.Provider> : withSaved}
  </QueryClientProvider>)
  return { onAction }
}

const savedViews: RecordTableSavedViews = {
  views: [{ route: '/sales/open', label: 'Open registers' }, { route: '/sales/closed', label: 'Closed registers' }],
  selectedRoute: '',
  onSelect: vi.fn(),
}

afterEach(() => { cleanup(); vi.clearAllMocks() })

describe('record table toolbar', () => {
  beforeEach(() => { useUIStore.setState({ density: 'comfortable' }) })

  it('labels the search field and focuses it with "/" from outside a text field', async () => {
    renderTable({})
    const search = await screen.findByRole('searchbox', { name: 'Search Registers' })
    expect(search.getAttribute('placeholder')).toBe('Search')
    expect(search.getAttribute('aria-keyshortcuts')).toBe('/')
    act(() => { fireEvent.keyDown(document.body, { key: '/' }) })
    expect(document.activeElement).toBe(search)
  })

  it.each([
    ['another text field has focus', 'input'],
    ['a modifier is held', 'modifier'],
  ])('leaves "/" alone when %s', async (_name, mode) => {
    renderTable({})
    const search = await screen.findByRole('searchbox', { name: 'Search Registers' })
    const other = document.createElement('input')
    document.body.appendChild(other)
    other.focus()
    act(() => { fireEvent.keyDown(mode === 'input' ? other : document.body, { key: '/', ctrlKey: mode === 'modifier' }) })
    expect(document.activeElement).not.toBe(search)
    other.remove()
  })

  it('shows All with the total and one chip per saved view, marking the applied one as pressed', async () => {
    renderTable({ saved: { ...savedViews, selectedRoute: '/sales/closed' } })
    const group = await screen.findByRole('group', { name: 'Saved filters' })
    const all = within(group).getByRole('button', { name: /^All\s*12$/ })
    expect(all.getAttribute('aria-pressed')).toBe('false')
    expect(within(group).getByRole('button', { name: 'Open registers' }).getAttribute('aria-pressed')).toBe('false')
    expect(within(group).getByRole('button', { name: 'Closed registers' }).getAttribute('aria-pressed')).toBe('true')
  })

  it.each<[string, string | RegExp, string]>([
    ['All', /^All\s*12$/, ''],
    ['a saved view', 'Open registers', '/sales/open'],
  ])('applies %s when its chip is clicked', async (_name, chipName, route) => {
    renderTable({ saved: savedViews })
    const group = await screen.findByRole('group', { name: 'Saved filters' })
    fireEvent.click(within(group).getByRole('button', { name: chipName }))
    expect(savedViews.onSelect).toHaveBeenCalledWith(route)
  })

  it.each([
    { viewport: 'split', wide: true },
    { viewport: 'overlay', wide: false },
  ])('keeps the search at its design width beside an open record at $viewport width', async ({ wide }) => {
    stubAppWidth(wide ? 1440 : 1100)
    try {
      renderTable({ recordRoute: { name: 'REG-1', setName: vi.fn() } })
      const search = await screen.findByRole('searchbox', { name: 'Search Registers' })
      const label = search.closest('label') as HTMLElement
      expect(label.className).toContain('flex-[0_1_260px]')
      expect(label.className.split(/\s+/)).not.toContain('basis-full')
      // The narrowed split list breaks after the search, so the chips start their own line; the overlay list is unchanged.
      expect(label.nextElementSibling?.classList.contains('basis-full')).toBe(wide)
    } finally {
      clearAppRoots()
    }
  })

  it('has no search, chips or density control in a compact side table', async () => {
    renderTable({ saved: savedViews, compact: true })
    expect(await screen.findByRole('heading', { name: 'Recent records' })).toBeTruthy()
    expect(screen.queryByRole('searchbox')).toBeNull()
    expect(screen.queryByRole('group', { name: 'Saved filters' })).toBeNull()
    expect(screen.queryByRole('radiogroup', { name: 'Row density' })).toBeNull()
  })

  it('shows the range once, in the footer, not in the toolbar', async () => {
    renderTable({})
    const search = await screen.findByRole('searchbox', { name: 'Search Registers' })
    expect(screen.getByText('1 to 2 of 12')).toBeTruthy()
    expect(search.closest('[class*="py-3"]')?.textContent).not.toContain('of 12')
  })

  it('sets the row density in the shared UI store', async () => {
    renderTable({})
    const group = await screen.findByRole('radiogroup', { name: 'Row density' })
    expect(within(group).getByRole('radio', { name: 'Comfortable' }).getAttribute('aria-checked')).toBe('true')
    fireEvent.click(within(group).getByRole('radio', { name: 'Compact' }))
    expect(useUIStore.getState().density).toBe('compact')
    expect(within(group).getByRole('radio', { name: 'Compact' }).getAttribute('aria-checked')).toBe('true')
  })

  it.each([
    ['a full editor', { create: true, write: true, delete: true }, ['Duplicate', 'Delete 1 register']],
    ['a reader', { create: false, write: false, delete: false }, []],
    ['a creator who cannot delete', { create: true, write: true, delete: false }, ['Duplicate']],
  ])('shows the selected-rows actions for %s', async (_name, permissions, expected) => {
    renderTable({ permissions })
    fireEvent.click((await screen.findAllByRole('checkbox', { name: 'Select Front' }))[0])
    const toolbar = screen.getByRole('toolbar', { name: 'Selected rows' })
    expect(within(toolbar).getByText('1 selected')).toBeTruthy()
    expect(within(toolbar).getByRole('button', { name: 'Email selected' })).toBeTruthy()
    expect(within(toolbar).queryAllByRole('button').map((button) => button.textContent?.replace('Esc', '').trim()).filter((label) => /^(Duplicate|Delete )/u.test(label ?? ''))).toEqual(expected)
    expect(screen.queryByRole('searchbox')).toBeNull()
  })

  it('names the delete action and its confirm by the count and record type', async () => {
    renderTable({ permissions: { create: true, write: true, delete: true } })
    fireEvent.click((await screen.findAllByRole('checkbox', { name: 'Select Front' }))[0])
    fireEvent.click(screen.getAllByRole('checkbox', { name: 'Select Back' })[0])
    const toolbar = screen.getByRole('toolbar', { name: 'Selected rows' })
    fireEvent.click(within(toolbar).getByRole('button', { name: 'Delete 2 registers' }))
    const dialog = screen.getByRole('alertdialog', { name: 'Delete 2 registers?' })
    expect(within(dialog).getByRole('button', { name: 'Delete 2 registers' })).toBeTruthy()
  })

  it('clears the selection with Esc and with the Clear button', async () => {
    renderTable({})
    fireEvent.click((await screen.findAllByRole('checkbox', { name: 'Select Front' }))[0])
    expect(screen.getByRole('toolbar', { name: 'Selected rows' })).toBeTruthy()
    fireEvent.keyDown(document.body, { key: 'Escape' })
    expect(screen.queryByRole('toolbar', { name: 'Selected rows' })).toBeNull()
    fireEvent.click((await screen.findAllByRole('checkbox', { name: 'Select Back' }))[0])
    fireEvent.click(within(screen.getByRole('toolbar', { name: 'Selected rows' })).getByRole('button', { name: /Clear/ }))
    expect(screen.queryByRole('toolbar', { name: 'Selected rows' })).toBeNull()
  })
})

describe('record table loading and footer', () => {
  it('draws eight skeleton rows on first load, with the checkbox skeleton first', async () => {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    client.setQueryData(['doctype', 'Register'], { doctype: { name: 'Register', title_field: 'register_name', fields: FIELDS }, permissions: {} })
    const Table = resolveComponentEntry('record_table')!.component
    render(<QueryClientProvider client={client}>
      <Table config={{ id: 't', type: 'record_table', region: 'main', position: 0, label: 'Registers', source_doctype: 'Register', desktop_columns: FIELDS.map((f) => f.fieldname) }} isLoading data={undefined} searchValue="" onAction={vi.fn()} />
    </QueryClientProvider>)
    const rows = document.querySelectorAll('[role="status"][aria-label="Loading registers…"] > div')
    expect(rows).toHaveLength(8)
    expect(rows[0].querySelector('[data-skel]')).not.toBeNull()
  })

  it('pages only past 50 records, with quiet Previous and Next', async () => {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    client.setQueryData(['doctype', 'Register'], { doctype: { name: 'Register', title_field: 'register_name', fields: FIELDS }, permissions: {} })
    const Table = resolveComponentEntry('record_table')!.component
    render(<QueryClientProvider client={client}>
      <Table config={{ id: 't', type: 'record_table', region: 'main', position: 0, label: 'Registers', source_doctype: 'Register', desktop_columns: FIELDS.map((f) => f.fieldname) }} data={{ data: ROWS, meta: { total: 120, limit: 50, page: 1 } }} searchValue="" onAction={vi.fn()} />
    </QueryClientProvider>)
    const nav = await screen.findByRole('navigation', { name: 'Records pagination' })
    expect(within(nav).getByRole('button', { name: 'Next page' })).toBeTruthy()
    expect(screen.getByText('1 to 2 of 120')).toBeTruthy()
  })
})

// Design match for the list table (fix-L3-metrics). Each row asserts the classes on the
// element that draws the line or colour.
describe('record table design classes', () => {
  it.each([
    ['wrapper is a 1px ws-line outline', () => screen.getByRole('table').parentElement, ['border', 'border-ws-line']],
    ['table text is ws-ink', () => screen.getByRole('table'), ['text-ws-ink']],
    ['header th border-bottom is ws-line', () => screen.getAllByRole('columnheader')[1], ['border-b', 'border-ws-line']],
    ['header checkbox th border-bottom is ws-line', () => screen.getAllByRole('columnheader')[0], ['border-b', 'border-ws-line']],
    ['body tr border-bottom is ws-line-faint', () => screen.getAllByRole('row')[1], ['border-b', 'border-ws-line-faint']],
    ['row checkbox box is 20px with 1.5px ws-line-control border', () => screen.getAllByRole('checkbox', { name: 'Select Front' })[0].nextElementSibling, ['size-5', 'border-[1.5px]', 'border-ws-line-control']],
    ['header checkbox box is 20px with 1.5px ws-line-control border', () => screen.getAllByRole('checkbox', { name: 'Select all rows on this page' })[0].nextElementSibling, ['size-5', 'border-[1.5px]', 'border-ws-line-control']],
    ['title text is weight 600', () => screen.getByRole('button', { name: 'Register Name: Front' }).querySelector('span'), ['font-semibold']],
  ])('%s', async (_name, element, classes) => {
    renderTable({})
    await screen.findAllByRole('checkbox', { name: 'Select Front' })
    const classList = (element() as Element).className.split(/\s+/)
    for (const token of classes) expect(classList).toContain(token)
  })

  it.each([
    ['Comfortable', 'rowsComfortable'],
    ['Compact', 'rowsCompact'],
  ] as const)('density %s draws the design icon', async (title, icon) => {
    renderTable({})
    await screen.findAllByRole('checkbox', { name: 'Select Front' })
    expect(screen.getByTitle(title).querySelector('path')?.getAttribute('d')).toBe(designIconPaths[icon])
  })
})

describe('record table keyboard row and header', () => {
  const rowNamed = (name: string) => screen.getByRole('row', { name: `Open ${name}` })

  // One focus bar for the table: it sits on the keyboard row, so its transform names the row index.
  const focusBarRow = () => {
    const transform = document.querySelector<HTMLElement>('[data-focus-bar]')?.style.transform ?? ''
    return transform.includes('* 0)') ? 0 : transform.includes('* 1)') ? 1 : -1
  }

  it('starts the keyboard row on the first row with the 3px focus bar', async () => {
    renderTable({})
    await screen.findAllByRole('checkbox', { name: 'Select Front' })
    expect(focusBarRow()).toBe(0)
  })

  it('moves the keyboard row with ArrowDown and J, and back with ArrowUp and K', async () => {
    renderTable({})
    await screen.findAllByRole('checkbox', { name: 'Select Front' })
    const table = screen.getByRole('table').parentElement as HTMLElement
    fireEvent.keyDown(rowNamed('Front'), { key: 'ArrowDown' })
    expect(focusBarRow()).toBe(1)
    fireEvent.keyDown(table, { key: 'k' })
    expect(focusBarRow()).toBe(0)
    fireEvent.keyDown(table, { key: 'j' })
    expect(focusBarRow()).toBe(1)
  })

  it('Space on the keyboard row toggles its selection and Enter opens it', async () => {
    renderTable({})
    await screen.findAllByRole('checkbox', { name: 'Select Front' })
    fireEvent.keyDown(rowNamed('Front'), { key: ' ' })
    expect((screen.getAllByRole('checkbox', { name: 'Select Front' })[0] as HTMLInputElement).checked).toBe(true)
    fireEvent.keyDown(rowNamed('Back'), { key: 'Enter' })
    // The opened drawer hides the page from the accessibility tree, so the row is read with hidden included.
    expect(screen.getByRole('row', { name: 'Open Back', hidden: true }).className).toContain('bg-ws-focus-row')
  })

  it('rows have no hover background; only selected or open rows are tinted', async () => {
    renderTable({})
    await screen.findAllByRole('checkbox', { name: 'Select Front' })
    expect(rowNamed('Back').className).not.toContain('hover:bg-ws-surface-2')
    expect(rowNamed('Back').className).not.toContain('bg-ws-sel')
  })

  it('header checkbox and row checkboxes are vertically centred', async () => {
    renderTable({})
    await screen.findAllByRole('checkbox', { name: 'Select Front' })
    expect(screen.getAllByRole('checkbox', { name: 'Select all rows on this page' })[0].parentElement?.className).toContain('align-middle')
    expect(screen.getAllByRole('checkbox', { name: 'Select Front' })[0].parentElement?.className).toContain('align-middle')
  })

  it('the wrapper carries the 12px outer radius and the header corners follow it', async () => {
    renderTable({})
    await screen.findAllByRole('checkbox', { name: 'Select Front' })
    const wrapper = screen.getByRole('table').parentElement as HTMLElement
    expect(wrapper.className).toContain('rounded-ws-card')
    expect(wrapper.className).toContain('[&_thead_th:first-child]:rounded-tl-[11px]')
    expect(wrapper.className).toContain('[&_thead_th:last-child]:rounded-tr-[11px]')
  })
})
