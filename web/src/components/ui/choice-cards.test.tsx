// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { renderToStaticMarkup } from 'react-dom/server'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { ChoiceCards, type ChoiceCardOption } from './choice-cards'

type Kind = 'customers' | 'products' | 'stock'

const options: ChoiceCardOption<Kind>[] = [
  { value: 'customers', title: 'Customers', description: 'Name, phone, group, credit limit' },
  { value: 'products', title: 'Products', description: 'Name, barcode, price, cost' },
  { value: 'stock', title: 'Opening stock', description: 'Product and how many you have' },
]

function renderCards(value: Kind | null = 'customers', onChange = vi.fn()) {
  render(<ChoiceCards label="What are you importing?" options={options} value={value} onChange={onChange} />)
  return onChange
}

describe('ChoiceCards', () => {
  afterEach(cleanup)

  it.each([
    { name: 'the group is a radiogroup with its label', token: 'role="radiogroup"' },
    { name: 'cards lay out in 200 px minimum columns with a 10 px gap', token: 'grid-cols-[repeat(auto-fit,minmax(200px,1fr))]' },
    { name: 'the card is a 12 px rounded box with a 1.5 px border and 14 px padding', token: 'rounded-ws-card border-[1.5px] p-3.5' },
    { name: 'the description is 13 px in ink-3', token: 'text-[13px] text-ws-ink-3' },
    { name: 'the selected card takes the ink border and selection fill', token: 'border-ws-ink bg-ws-sel' },
  ])('$name', ({ token }) => {
    expect(renderToStaticMarkup(<ChoiceCards label="What are you importing?" options={options} value="customers" onChange={() => undefined} />)).toContain(token)
  })

  it('exposes each card as a radio with aria-checked', () => {
    renderCards('products')
    expect(screen.getByRole('radiogroup', { name: 'What are you importing?' })).toBeTruthy()
    expect(screen.getByRole('radio', { name: /Products/ }).getAttribute('aria-checked')).toBe('true')
    expect(screen.getByRole('radio', { name: /Customers/ }).getAttribute('aria-checked')).toBe('false')
  })

  it.each([
    { value: 'customers' as const, focusable: 'Customers' },
    { value: 'stock' as const, focusable: 'Opening stock' },
    { value: null, focusable: 'Customers' },
  ])('roving tabindex puts Tab on the chosen card ($value)', ({ value, focusable }) => {
    renderCards(value)
    const radios = screen.getAllByRole('radio')
    const tabbable = radios.filter((radio) => radio.tabIndex === 0)
    expect(tabbable.map((radio) => radio.textContent)).toEqual([expect.stringContaining(focusable)])
  })

  it.each([
    { key: 'ArrowRight', from: 'customers' as const, to: 'products' },
    { key: 'ArrowDown', from: 'products' as const, to: 'stock' },
    { key: 'ArrowLeft', from: 'products' as const, to: 'customers' },
    { key: 'ArrowUp', from: 'customers' as const, to: 'stock' },
    { key: 'End', from: 'customers' as const, to: 'stock' },
    { key: 'Home', from: 'stock' as const, to: 'customers' },
  ])('$key moves from $from to $to and selects it', ({ key, from, to }) => {
    const onChange = renderCards(from)
    fireEvent.keyDown(screen.getByRole('radio', { name: new RegExp(from === 'customers' ? 'Customers' : from === 'products' ? 'Products' : 'Opening stock') }), { key })
    expect(onChange).toHaveBeenCalledWith(to)
  })

  it('a click picks the card', () => {
    const onChange = renderCards('customers')
    fireEvent.click(screen.getByRole('radio', { name: /Opening stock/ }))
    expect(onChange).toHaveBeenCalledWith('stock')
  })

  it('does nothing when disabled', () => {
    const onChange = vi.fn()
    render(<ChoiceCards label="What are you importing?" options={options} value="customers" onChange={onChange} disabled />)
    fireEvent.click(screen.getByRole('radio', { name: /Products/ }))
    expect((screen.getByRole('radio', { name: /Products/ }) as HTMLButtonElement).disabled).toBe(true)
    expect(onChange).not.toHaveBeenCalled()
  })
})
