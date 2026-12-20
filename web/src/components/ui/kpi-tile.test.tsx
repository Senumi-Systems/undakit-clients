// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { KpiTile } from './kpi-tile'

afterEach(() => cleanup())

describe('KpiTile change line', () => {
  it.each<[string, { change: number; comparedWith: string }, string, string]>([
    ['an increase is green with an up arrow', { change: 11, comparedWith: 'the period before' }, '▲ 11.0% vs before', 'text-ws-success-ink'],
    ['a decrease is red with a down arrow', { change: -7, comparedWith: 'the period before' }, '▼ 7.0% vs before', 'text-ws-red-ink'],
  ])('%s', (_, props, text, tone) => {
    render(<KpiTile label="Sales" value="KES 147,842" {...props} />)
    const line = screen.getByText(text)
    expect(line.className).toContain(tone)
  })

  it('with compare off shows the range name in place of a change', () => {
    render(<KpiTile label="Sales" value="KES 0" rangeName="7 days" />)
    expect(screen.getByText('7 days').className).toContain('text-ws-ink-3')
    expect(screen.queryByText(/vs before/)).toBeNull()
    expect(screen.queryByText(/[▲▼]/)).toBeNull()
  })

  it('a null change says there is no earlier data, never a zero change', () => {
    render(<KpiTile label="Sales" value="KES 0" change={null} />)
    expect(screen.getByText('No earlier data').className).toContain('whitespace-nowrap')
    expect(screen.queryByText(/[▲▼]/)).toBeNull()
  })

  it('shows the optional note under the value', () => {
    render(<KpiTile label="Owed to you" value="KES 48,300" note="Open invoices" />)
    expect(screen.getByText('Open invoices')).toBeTruthy()
  })

  it('the number is 18 px, growing to 22 px in a tile 200 px wide; bold, tabular, and never wrapped', () => {
    render(<KpiTile label="Sales" value="KES 1" />)
    const value = screen.getByText('1').parentElement
    for (const token of ['text-[18px]', '@[200px]/kpi-tile:text-[22px]', 'font-bold', 'tabular-nums', 'whitespace-nowrap']) expect(value?.className).toContain(token)
  })

  it('the currency code is 14 px beside the number', () => {
    render(<KpiTile label="Sales" value="KES 16,445" />)
    expect(screen.getByText('KES').className).toContain('text-sm')
    expect(screen.getByText('16,445')).toBeTruthy()
  })
})

describe('KpiTile drill-down', () => {
  it('without onDrill the tile is not a button', () => {
    render(<KpiTile label="Sales" value="KES 1" />)
    expect(screen.queryByRole('button')).toBeNull()
  })

  it('with onDrill the whole tile is a button named label plus value', () => {
    render(<KpiTile label="Sales" value="KES 147,842" change={11} comparedWith="the period before" onDrill={() => undefined} />)
    const button = screen.getByRole('button', { name: 'Sales, KES 147,842' })
    expect(button.getAttribute('aria-describedby')).toBeTruthy()
    const described = button.getAttribute('aria-describedby')
    expect(described === null ? null : document.getElementById(described)?.textContent).toBe('▲ 11.0% vs before')
  })

  it.each([
    { name: 'Enter', key: '{Enter}' },
    { name: 'a click', key: 'click' },
  ])('opens on $name', async ({ key }) => {
    const onDrill = vi.fn()
    const user = userEvent.setup()
    render(<KpiTile label="Sales" value="KES 1" onDrill={onDrill} />)
    const button = screen.getByRole('button', { name: 'Sales, KES 1' })
    if (key === 'click') await user.click(button)
    else {
      button.focus()
      await user.keyboard(key)
    }
    expect(onDrill).toHaveBeenCalledTimes(1)
  })
})

describe('KpiTile loading', () => {
  it('shows the label and grey bars, not the value', () => {
    const { container } = render(<KpiTile label="Sales" value="KES 1" loading />)
    expect(screen.getByText('Sales')).toBeTruthy()
    expect(screen.queryByText('KES 1')).toBeNull()
    expect(container.querySelectorAll('[data-skel]').length).toBe(2)
    expect(container.querySelector('[aria-busy="true"]')).toBeTruthy()
  })
})
