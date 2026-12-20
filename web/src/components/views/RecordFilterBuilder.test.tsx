// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import type { Field } from '@/types/undakit'
import { useUIStore } from '@/lib/ui-store'
import { RecordFilterBuilder } from './RecordFilterBuilder'

// The footer's "of total" comes from the list API: 12 records exist. The match count is the open list's own (set in the store).
// Supplier rows answer a link picker; every other list only reports its total.
vi.mock('@/lib/api/resources', () => ({
  fetchList: vi.fn(async (doctype: string, params: { filters?: string } = {}) => ({
    data: doctype === 'Supplier' ? [{ name: 'SUP-0001' }, { name: 'SUP-0002' }] : [],
    meta: { total: params.filters ? 4 : 12 },
  })),
}))

vi.mock('@/lib/site-settings', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/site-settings')>()),
  useSiteSettings: () => ({ data: { currency: 'KES', currency_precision: 0 } }),
}))

const field = (overrides: Partial<Field> & Pick<Field, 'fieldname' | 'fieldtype' | 'label'>) => ({ options: '', ...overrides }) as Field

const fields = [
  field({ fieldname: 'owes', label: 'Owes', fieldtype: 'Currency' }),
  field({ fieldname: 'group', label: 'Group', fieldtype: 'Select', options: 'Retail\nWholesale\nStaff' }),
  field({ fieldname: 'name', label: 'Name', fieldtype: 'Data' }),
  field({ fieldname: 'last', label: 'Last visit', fieldtype: 'Date' }),
  field({ fieldname: 'supplier', label: 'Supplier', fieldtype: 'Link', options: 'Supplier' }),
]

function renderBuilder(overrides: Partial<Parameters<typeof RecordFilterBuilder>[0]> = {}) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(<QueryClientProvider client={client}><RecordFilterBuilder doctype="Customer" title="Customers" fields={fields} {...overrides} /></QueryClientProvider>)
}

const rules = () => useUIStore.getState().filterStates.Customer?.rules ?? []
const listed = (count: number) => useUIStore.setState({ listMatches: { Customer: count } })

describe('RecordFilterBuilder', () => {
  beforeEach(() => useUIStore.setState({ filterStates: {}, listMatches: {} }))
  afterEach(() => cleanup())

  it('draws the Filter chip dashed and closed when there are no rules', () => {
    renderBuilder()
    const chip = screen.getByRole('button', { name: /^Filter/ })
    expect(chip.getAttribute('aria-expanded')).toBe('false')
    expect(chip.className).toContain('border-dashed')
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it('shows each complete rule as a chip with its condition and value', () => {
    useUIStore.setState({ filterStates: { Customer: { match: 'all', rules: [{ field: 'owes', kind: 'num', op: 'gt', value: '1000', money: true }] } } })
    renderBuilder()
    expect(screen.getByRole('button', { name: /^Owes is more than KES\s1,000$/ })).toBeTruthy()
    expect(screen.getByRole('button', { name: /^Filter/ }).textContent).toContain('1')
  })

  it('the Filter trigger joins the toolbar row on phones, pinned left', () => {
    useUIStore.setState({ filterStates: { Customer: { match: 'all', rules: [{ field: 'owes', kind: 'num', op: 'gt', value: '1000', money: true }] } } })
    renderBuilder()
    const chip = screen.getByRole('button', { name: /^Filter/ })
    expect(chip.querySelector('span')?.textContent).toBe('1')
    expect(chip.parentElement?.className).toContain('@max-[760px]/ws:contents')
  })

  it('leaves out rules without a value from the chips and the count', () => {
    useUIStore.setState({ filterStates: { Customer: { match: 'all', rules: [{ field: 'owes', kind: 'num', op: 'gt', value: '' }] } } })
    renderBuilder()
    expect(screen.queryByRole('button', { name: /Remove filter/ })).toBeNull()
    expect(screen.getByRole('button', { name: /^Filter/ }).textContent).toBe('Filter')
  })

  it('opens with one blank rule and asks for a value when Done is pressed', () => {
    renderBuilder()
    fireEvent.click(screen.getByRole('button', { name: /^Filter/ }))
    expect(screen.getByRole('dialog', { name: 'Filters' })).toBeTruthy()
    expect(rules()).toHaveLength(1)
    fireEvent.click(screen.getByRole('button', { name: 'Done' }))
    expect(screen.getByRole('alert').textContent).toBe('Enter an amount, like 1,000.')
    expect(screen.getByRole('dialog', { name: 'Filters' })).toBeTruthy()
  })

  it('removes a chip from its own remove button', () => {
    useUIStore.setState({ filterStates: { Customer: { match: 'all', rules: [{ field: 'group', kind: 'choice', op: 'any', value: ['Retail'] }] } } })
    renderBuilder()
    expect(screen.getByRole('button', { name: 'Group is any of Retail' })).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Remove filter Group is any of Retail' }))
    expect(rules()).toEqual([])
  })

  it('Clear drops every rule and closes the builder', () => {
    useUIStore.setState({ filterStates: { Customer: { match: 'all', rules: [{ field: 'owes', kind: 'num', op: 'lt', value: '50' }] } } })
    renderBuilder()
    fireEvent.click(screen.getByRole('button', { name: /^Filter/ }))
    fireEvent.click(screen.getByRole('button', { name: 'Clear' }))
    expect(rules()).toEqual([])
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it('renders nothing when no list field can be filtered', () => {
    const { container } = renderBuilder({ fields: [] })
    expect(container.innerHTML).toBe('')
  })

  it('the footer reads "{shown} of {total} match" with the list\'s own match count', async () => {
    useUIStore.setState({ filterStates: { Customer: { match: 'all', rules: [{ field: 'owes', kind: 'num', op: 'gt', value: '1000', money: true }] } } })
    listed(4)
    renderBuilder()
    fireEvent.click(screen.getByRole('button', { name: /^Filter/ }))
    expect(await screen.findByText('4 of 12 customers match')).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Show 4 customers' })).toBeTruthy()
  })

  it('with no filters the footer shows every record, from the same list count', async () => {
    listed(12)
    renderBuilder()
    fireEvent.click(screen.getByRole('button', { name: /^Filter/ }))
    expect(await screen.findByText('12 of 12 customers match')).toBeTruthy()
  })

  it('the count sits centred in a fixed 18 px filled circle on the filter button', () => {
    useUIStore.setState({ filterStates: { Customer: { match: 'all', rules: [{ field: 'owes', kind: 'num', op: 'gt', value: '1000', money: true }] } } })
    renderBuilder()
    const count = screen.getByRole('button', { name: /^Filter/ }).querySelector('span')
    expect(count?.textContent).toBe('1')
    for (const cls of ['size-[18px]', 'grid', 'place-items-center', 'rounded-full', 'bg-ws-ink', 'text-ws-paper', 'tabular-nums', 'leading-none']) {
      expect(count?.className.split(' ')).toContain(cls)
    }
    expect(count?.className).not.toMatch(/\bpx-|\bp-/)
  })

  it('the Filter button is tinted while filters apply and has no count circle without rules', () => {
    const { unmount } = renderBuilder()
    expect(screen.getByRole('button', { name: /^Filter/ }).className).not.toContain('bg-ws-sel')
    expect(screen.getByRole('button', { name: /^Filter/ }).querySelector('span')).toBeNull()
    unmount()
    useUIStore.setState({ filterStates: { Customer: { match: 'all', rules: [{ field: 'owes', kind: 'num', op: 'gt', value: '1', money: true }] } } })
    renderBuilder()
    expect(screen.getByRole('button', { name: /^Filter/ }).className).toContain('bg-ws-sel')
  })

  it('opens as a bottom sheet on phones, anchored and sized by the shared Popover', () => {
    window.innerWidth = 390
    try {
      renderBuilder()
      fireEvent.click(screen.getByRole('button', { name: /^Filter/ }))
      const classes = screen.getByRole('dialog', { name: 'Filters' }).className.split(/\s+/u)
      expect(classes).toEqual(expect.arrayContaining(['bottom-0', 'rounded-t-[20px]']))
    } finally {
      window.innerWidth = 1024
    }
  })

  it('Escape closes the builder and drops rules left without a value', () => {
    renderBuilder()
    fireEvent.click(screen.getByRole('button', { name: /^Filter/ }))
    fireEvent.keyDown(screen.getByRole('dialog', { name: 'Filters' }), { key: 'Escape' })
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(rules()).toEqual([])
  })

  it('"Match all or any" is a segmented control that sets the match', () => {
    useUIStore.setState({ filterStates: { Customer: { match: 'all', rules: [{ field: 'owes', kind: 'num', op: 'gt', value: '1', money: true }] } } })
    renderBuilder()
    fireEvent.click(screen.getByRole('button', { name: /^Filter/ }))
    fireEvent.click(screen.getByRole('radio', { name: 'any' }))
    expect(useUIStore.getState().filterStates.Customer?.match).toBe('any')
  })

  it('a rule after the first reads "and", or "or" when matching any', () => {
    useUIStore.setState({ filterStates: { Customer: { match: 'any', rules: [
      { field: 'owes', kind: 'num', op: 'gt', value: '1', money: true },
      { field: 'group', kind: 'choice', op: 'any', value: ['Staff'] },
    ] } } })
    renderBuilder()
    fireEvent.click(screen.getByRole('button', { name: /^Filter/ }))
    expect(screen.getByText('Where')).toBeTruthy()
    expect(screen.getByText('or')).toBeTruthy()
  })

  it('shows an empty filter as "No filters yet. Every customer shows."', () => {
    useUIStore.setState({ filterStates: { Customer: { match: 'all', rules: [{ field: 'owes', kind: 'num', op: 'gt', value: '1', money: true }] } } })
    renderBuilder()
    fireEvent.click(screen.getByRole('button', { name: /^Filter/ }))
    fireEvent.click(screen.getByRole('button', { name: 'Remove this filter' }))
    expect(screen.getByText('No filters yet. Every customer shows.')).toBeTruthy()
  })

  describe('by field kind', () => {
    it('text: contains, is exactly and is empty; a typed value is needed unless empty', () => {
      useUIStore.setState({ filterStates: { Customer: { match: 'all', rules: [{ field: 'name', kind: 'text', op: 'has', value: '' }] } } })
      renderBuilder()
      fireEvent.click(screen.getByRole('button', { name: /^Filter/ }))
      fireEvent.click(screen.getByRole('combobox', { name: 'Condition' }))
      expect(screen.getByRole('option', { name: 'contains' })).toBeTruthy()
      expect(screen.getByRole('option', { name: 'is exactly' })).toBeTruthy()
      expect(screen.getByRole('option', { name: 'is empty' })).toBeTruthy()
      fireEvent.click(screen.getByRole('option', { name: 'contains' }))
      expect(screen.getByPlaceholderText('Type a value')).toBeTruthy()
      fireEvent.click(screen.getByRole('button', { name: 'Done' }))
      expect(screen.getByRole('alert').textContent).toBe('Enter a value.')
      fireEvent.change(screen.getByRole('textbox', { name: 'Value' }), { target: { value: 'Wanjiku' } })
      fireEvent.click(screen.getByRole('button', { name: 'Done' }))
      expect(rules()[0]?.value).toBe('Wanjiku')
    })

    it('text "is empty" needs no value and says so', () => {
      useUIStore.setState({ filterStates: { Customer: { match: 'all', rules: [{ field: 'name', kind: 'text', op: 'empty', value: '' }] } } })
      renderBuilder()
      fireEvent.click(screen.getByRole('button', { name: /^Filter/ }))
      expect(screen.getByText('No value needed')).toBeTruthy()
      fireEvent.click(screen.getByRole('button', { name: 'Done' }))
      expect(screen.queryByRole('alert')).toBeNull()
    })

    it('amount: the box names the currency and a non-number is refused with the fix', () => {
      useUIStore.setState({ filterStates: { Customer: { match: 'all', rules: [{ field: 'owes', kind: 'num', op: 'gt', value: '', money: true }] } } })
      renderBuilder()
      fireEvent.click(screen.getByRole('button', { name: /^Filter/ }))
      expect(screen.getByPlaceholderText('Amount in KES')).toBeTruthy()
      fireEvent.change(screen.getByRole('textbox', { name: 'Value' }), { target: { value: 'lots' } })
      fireEvent.click(screen.getByRole('button', { name: 'Done' }))
      expect(screen.getByRole('alert').textContent).toBe('Enter an amount, like 1,000.')
      fireEvent.change(screen.getByRole('textbox', { name: 'Value' }), { target: { value: '1,000' } })
      fireEvent.click(screen.getByRole('button', { name: 'Done' }))
      expect(rules()[0]?.value).toBe('1,000')
    })

    it('choice: "any of" and "none of" pick from the field options as chips', () => {
      useUIStore.setState({ filterStates: { Customer: { match: 'all', rules: [{ field: 'group', kind: 'choice', op: 'any', value: [] }] } } })
      renderBuilder()
      fireEvent.click(screen.getByRole('button', { name: /^Filter/ }))
      fireEvent.click(screen.getByRole('button', { name: 'Done' }))
      expect(screen.getByRole('alert').textContent).toBe('Enter a value.')
      fireEvent.click(screen.getByRole('button', { name: 'Retail' }))
      fireEvent.click(screen.getByRole('button', { name: 'Wholesale' }))
      expect(rules()[0]?.value).toEqual(['Retail', 'Wholesale'])
      expect(screen.getByRole('button', { name: 'Retail' }).getAttribute('aria-pressed')).toBe('true')
      expect(screen.getByRole('button', { name: 'Staff' }).getAttribute('aria-pressed')).toBe('false')
      expect(screen.getByRole('button', { name: 'Group is any of Retail or Wholesale' })).toBeTruthy()
    })

    it('date: "in the last" takes whole days, "before" takes a day from the picker', () => {
      useUIStore.setState({ filterStates: { Customer: { match: 'all', rules: [{ field: 'last', kind: 'date', op: 'within', value: '' }] } } })
      renderBuilder()
      fireEvent.click(screen.getByRole('button', { name: /^Filter/ }))
      expect(screen.getByPlaceholderText('Days, like 30')).toBeTruthy()
      fireEvent.click(screen.getByRole('button', { name: 'Done' }))
      expect(screen.getByRole('alert').textContent).toBe('Enter a number of days.')
    })

    it('date "is before" opens the date picker, not a text box', () => {
      useUIStore.setState({ filterStates: { Customer: { match: 'all', rules: [{ field: 'last', kind: 'date', op: 'before', value: '2026-11-01' }] } } })
      renderBuilder()
      fireEvent.click(screen.getByRole('button', { name: /^Filter/ }))
      expect(screen.queryByRole('textbox', { name: 'Value' })).toBeNull()
      expect(screen.getByRole('button', { name: 'Value' }).textContent).toContain('Sun 1 Nov 2026')
      expect(screen.getByRole('button', { name: 'Last visit is before 2026-11-01' })).toBeTruthy()
    })

    it('link: "is" picks a record from the linked DocType', async () => {
      useUIStore.setState({ filterStates: { Customer: { match: 'all', rules: [{ field: 'supplier', kind: 'link', op: 'is', value: '' }] } } })
      renderBuilder()
      fireEvent.click(screen.getByRole('button', { name: /^Filter/ }))
      const box = screen.getByRole('combobox', { name: 'Supplier' })
      fireEvent.change(box, { target: { value: 'SUP' } })
      fireEvent.click(await screen.findByRole('option', { name: 'SUP-0002' }))
      expect(rules()[0]?.value).toBe('SUP-0002')
      expect(screen.getByRole('button', { name: 'Supplier is SUP-0002' })).toBeTruthy()
    })
  })
})
