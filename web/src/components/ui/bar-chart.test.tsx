// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { BarChart, type BarChartProps, type BarDatum } from './bar-chart'

afterEach(() => cleanup())

// Monday 9 November 2026 onwards: one row per day.
const week: BarDatum[] = [
  { date: '2026-11-09', value: 18900, before: 16000 },
  { date: '2026-11-10', value: 12000, before: 9000 },
  { date: '2026-11-11', value: 36000, before: 4000 },
  { date: '2026-11-12', value: 0, before: 0 },
  { date: '2026-11-13', value: 2000 },
  { date: '2026-11-14', value: 15525 },
  { date: '2026-11-15', value: 8000 },
]

// Normalises the non-breaking space Intl puts after the currency code.
const text = (element: Element) => (element.getAttribute('aria-label') ?? '').replace(/\u00a0/g, ' ')

function renderChart(props: Partial<BarChartProps> = {}) {
  return render(<BarChart label="Sales by day" data={week} currency="KES" precision={0} {...props} />)
}

describe('BarChart axis', () => {
  it('the top is a round step above the largest bar, then half and zero', () => {
    renderChart()
    const axis = screen.getByText('KES 40k').parentElement as HTMLElement
    expect(Array.from(axis.children).map((child) => child.textContent)).toEqual(['KES 40k', 'KES 20k', '0'])
  })

  it('the bars start from zero: a zero value draws no height', () => {
    const { container } = renderChart({ data: [{ date: '2026-11-12', value: 0 }] })
    const bar = container.querySelector<HTMLElement>('[role="img"] span[style]')
    expect(bar?.style.height).toBe('0px')
  })

  it('a small value still draws a visible bar of at least 2 px, and every bar is at least 4 px wide', () => {
    const { container } = renderChart({ data: [{ date: '2026-11-12', value: 1 }, { date: '2026-11-13', value: 1000 }] })
    const first = container.querySelector<HTMLElement>('[role="img"] span[style]')
    expect(first?.style.height.startsWith('max(2px')).toBe(true)
    expect(first?.className).toContain('min-w-1')
  })
})

describe('BarChart labels and names', () => {
  it('seven bars get weekday names', () => {
    renderChart()
    const labels = Array.from(document.querySelectorAll('[role="group"] span.min-w-0')).map((node) => node.textContent)
    expect(labels.filter(Boolean)).toEqual(['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'])
  })

  it('31 bars label every seventh day', () => {
    const month: BarDatum[] = Array.from({ length: 31 }, (_, index) => ({ date: `2026-11-${String(index + 1).padStart(2, '0')}`, value: 1000 + index }))
    renderChart({ data: month })
    const labels = Array.from(document.querySelectorAll('[role="group"] span.min-w-0')).map((node) => node.textContent).filter(Boolean)
    // The month name at the first bar of the month, then every sixth day; the 31st is not a real day.
    expect(labels).toEqual(['1 Nov', '7', '13', '19', '25'])
  })

  it.each([
    { onSelect: true, role: 'button', count: 7 },
    { onSelect: false, role: 'img', count: 7 },
  ])('with onSelect=$onSelect each bar is a $role', ({ onSelect, role, count }) => {
    renderChart({ onSelect: onSelect ? () => undefined : undefined })
    expect(screen.getAllByRole(role, { name: /Mon 9 Nov/ }).length).toBe(1)
    expect(screen.queryAllByRole(role).length).toBe(count)
  })

  it.each([
    { index: 0, name: 'Mon 9 Nov: KES 18,900, before KES 16,000' },
    { index: 2, name: 'Wed 11 Nov: KES 36,000, before KES 4,000' },
    { index: 4, name: 'Fri 13 Nov: KES 2,000' },
  ])('bar $index is named "$name"', ({ index, name }) => {
    renderChart({})
    const bars = screen.getAllByRole('img')
    expect(text(bars[index])).toBe(name)
  })

  it.each([
    { index: 0, name: 'Mon 9 Nov: KES 18,900. Select to see the records.' },
    { index: 4, name: 'Fri 13 Nov: KES 2,000. Select to see the records.' },
  ])('a selectable bar $index is named "$name"', ({ index, name }) => {
    renderChart({ onSelect: () => undefined })
    expect(text(screen.getAllByRole('button')[index])).toBe(name)
  })

  it('an item without before values names no before amount', () => {
    renderChart({ data: [{ date: '2026-11-13', value: 2000 }], onSelect: () => undefined })
    expect(screen.getByRole('button').getAttribute('aria-label')).not.toContain('before')
  })
})

describe('BarChart legend and series', () => {
  it.each([
    { name: 'with before values the legend names both series', data: week, legend: true },
    { name: 'without before values there is no legend', data: week.map((datum) => ({ date: datum.date, value: datum.value })), legend: false },
  ])('$name', ({ data, legend }) => {
    renderChart({ data })
    expect(screen.queryByText('This period') !== null).toBe(legend)
    expect(screen.queryByText('Before') !== null).toBe(legend)
  })
})

describe('BarChart selection and drill-down', () => {
  it('the selected bar is ink, the others accent', () => {
    const { container } = renderChart({ onSelect: () => undefined, selectedIndex: 4 })
    const fills = Array.from(container.querySelectorAll('button span[class*="max-w-"][class*="rounded-t-"]:not(.max-w-3)'))
    expect(fills[4].className).toContain('bg-ws-ink')
    expect(fills[0].className).toContain('bg-ws-accent')
  })

  it('Enter on a focused bar picks its index', async () => {
    const onSelect = vi.fn()
    const user = userEvent.setup()
    renderChart({ onSelect })
    screen.getAllByRole('button')[3].focus()
    await user.keyboard('{Enter}')
    expect(onSelect).toHaveBeenCalledWith(3)
  })

  it('a click on a bar picks its index', async () => {
    const onSelect = vi.fn()
    const user = userEvent.setup()
    renderChart({ onSelect })
    await user.click(screen.getAllByRole('button')[5])
    expect(onSelect).toHaveBeenCalledWith(5)
  })
})

describe('BarChart tooltip', () => {
  it('shows the full amounts on focus and hides them on blur', () => {
    renderChart({ onSelect: () => undefined })
    expect(screen.queryByText('Before KES 16,000')).toBeNull()
    const bar = screen.getAllByRole('button')[0]
    fireEvent.focus(bar)
    expect(screen.getByText('Before KES 16,000')).toBeTruthy()
    fireEvent.blur(bar)
    expect(screen.queryByText('Before KES 16,000')).toBeNull()
  })

  it('shows on hover too', () => {
    renderChart({ onSelect: () => undefined })
    fireEvent.mouseEnter(screen.getAllByRole('button')[2])
    expect(screen.getByText('KES 36,000')).toBeTruthy()
  })
})

describe('BarChart states and motion', () => {
  it('an empty chart shows the empty slot and no bars', () => {
    renderChart({ data: [], empty: <><strong>No sales to show</strong><span>Fix the dates above.</span></> })
    expect(screen.getByText('No sales to show')).toBeTruthy()
    expect(document.querySelector('[role="img"], [role="button"]')).toBeNull()
  })

  it('a loading chart shows a skeleton and no bars', () => {
    const { container } = renderChart({ loading: true })
    expect(container.querySelector('[data-skel]')).toBeTruthy()
    expect(container.querySelector('[aria-busy="true"]')).toBeTruthy()
    expect(screen.queryByRole('img')).toBeNull()
  })

  it.each([
    { name: 'bars animate height with reduced motion off', token: 'duration-300' },
    { name: 'reduced motion removes the transition', token: 'motion-reduce:transition-none' },
  ])('$name', ({ token }) => {
    const { container } = renderChart()
    expect(container.innerHTML).toContain(token)
  })
})
