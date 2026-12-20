// @vitest-environment jsdom
import { cleanup, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { RankedBars, type RankedBarsProps, type RankedRow } from './ranked-bars'

afterEach(() => cleanup())

const rows: RankedRow[] = [
  { key: 'unga', label: 'Unga 2 kg', value: 71760 },
  { key: 'sugar', label: 'Sugar 1 kg', value: 34680 },
  { key: 'oil', label: 'Cooking oil 1 L', value: 31680 },
  { key: 'zero', label: 'Discontinued', value: 0 },
]

function renderRanked(props: Partial<RankedBarsProps> = {}) {
  return render(<RankedBars label="Best sellers" rows={rows} currency="KES" precision={0} {...props} />)
}

// Intl puts a non-breaking space after the currency code; normalise it for comparison.
const plain = (text: string | null) => (text ?? '').replace(/\u00a0/g, ' ')

describe('RankedBars rows', () => {
  it('lists rows in the order given, each with its short value', () => {
    renderRanked()
    const items = screen.getAllByRole('listitem')
    expect(items.map((item) => plain(item.textContent))).toEqual([
      'Unga 2 kgKES 71.8k',
      'Sugar 1 kgKES 34.7k',
      'Cooking oil 1 LKES 31.7k',
      'DiscontinuedKES 0',
    ])
  })

  it.each([
    { key: 'unga', percent: 100 },
    { key: 'sugar', percent: (34680 / 71760) * 100 },
    { key: 'zero', percent: 0 },
  ])('the bar for $key is $percent% of the largest row', ({ key, percent }) => {
    const { container } = renderRanked()
    const item = container.querySelector(`li:nth-child(${rows.findIndex((row) => row.key === key) + 1})`) as HTMLElement
    const fill = item.querySelector('[aria-hidden="true"] > span') as HTMLElement
    expect(parseFloat(fill.style.width)).toBeCloseTo(percent, 2)
  })

  it('draws no bar widths when every row is zero', () => {
    const { container } = renderRanked({ rows: [{ key: 'a', label: 'A', value: 0 }] })
    expect((container.querySelector('li [aria-hidden="true"] > span') as HTMLElement).style.width).toBe('0%')
  })
})

describe('RankedBars drill-down', () => {
  it('without onSelect rows are not buttons', () => {
    renderRanked()
    expect(screen.queryByRole('button')).toBeNull()
  })

  it('with onSelect each row is a button named with its full amount', () => {
    renderRanked({ onSelect: () => undefined })
    expect(screen.getByRole('button', { name: /^Unga 2 kg: KES\s71,760\. Select to see the records\.$/ })).toBeTruthy()
    expect(screen.getAllByRole('button').length).toBe(rows.length)
  })

  it('Enter on a focused row picks its key', async () => {
    const onSelect = vi.fn()
    const user = userEvent.setup()
    renderRanked({ onSelect })
    screen.getByRole('button', { name: /Sugar 1 kg/ }).focus()
    await user.keyboard('{Enter}')
    expect(onSelect).toHaveBeenCalledWith('sugar')
  })

  it.each([
    { selectedKey: 'oil', selected: true },
    { selectedKey: 'unga', selected: false },
  ])('row "$selectedKey" selected is $selected', ({ selectedKey, selected }) => {
    renderRanked({ onSelect: () => undefined, selectedKey })
    const oil = within(screen.getByRole('list')).getByRole('button', { name: /Cooking oil/ })
    expect(oil.className.includes('bg-ws-sel')).toBe(selected)
  })
})

describe('RankedBars states', () => {
  it('no rows shows the empty slot', () => {
    renderRanked({ rows: [], empty: <span>Nothing sold in this range.</span> })
    expect(screen.getByText('Nothing sold in this range.')).toBeTruthy()
    expect(screen.queryByRole('list')).toBeNull()
  })

  it('loading shows grey rows and no list', () => {
    const { container } = renderRanked({ loading: true })
    expect(container.querySelectorAll('[data-skel]').length).toBe(5)
    expect(screen.queryByRole('list')).toBeNull()
    expect(container.querySelector('[aria-busy="true"]')).toBeTruthy()
  })
})
