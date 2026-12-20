// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { DrawerCount } from './DrawerCount'
import { drawerTotal, type Denomination } from './drawer-count'

const denominations: Denomination[] = [{ value: '1000', kind: 'note' }, { value: '20', kind: 'coin' }]
afterEach(cleanup)

describe('DrawerCount', () => {
  it('shows one row per denomination with its line value, and the total', () => {
    const counts = { '1000': 2, '20': 3 }
    render(<DrawerCount label="Opening float by note and coin" idPrefix="t" denominations={denominations} quantities={counts} onChange={vi.fn()} total={drawerTotal(denominations, counts)} currency="KES" precision={0} />)
    const text = (element: Element | null) => element?.textContent?.replace(/\u00a0/g, ' ')
    const group = screen.getByRole('group', { name: 'Opening float by note and coin' })
    expect(text(group)).toContain('2,000')
    expect(text(group)).toContain('60')
    expect(text(screen.getByLabelText(/^1,000/).closest('div'))).toContain('note')
    expect((screen.getByLabelText(/^1,000/) as HTMLInputElement).value).toBe('2')
    expect(text(screen.getByText('Total').nextElementSibling)).toBe('KES 2,060')
  })

  it('reports the full counts on each edit and reads only digits', () => {
    const onChange = vi.fn()
    render(<DrawerCount label="Count" idPrefix="t" denominations={denominations} quantities={{ '1000': 1 }} onChange={onChange} total="1000" currency="KES" precision={0} />)
    fireEvent.change(screen.getByLabelText(/^20 /), { target: { value: '4' } })
    expect(onChange).toHaveBeenLastCalledWith({ '1000': 1, '20': 4 })
    fireEvent.change(screen.getByLabelText(/^1,000/), { target: { value: '' } })
    expect(onChange).toHaveBeenLastCalledWith({ '1000': 0 })
  })
})
