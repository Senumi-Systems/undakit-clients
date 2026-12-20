// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { useState } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { Field } from './field'
import { MoneyInput } from './money-input'
import { MONEY_ERROR, PHONE_ERROR, formatMoneyText, formatPhoneText, normalisePhone } from './money-format'

describe('formatMoneyText', () => {
  it.each([
    { value: '20000', precision: 0, want: '20,000' },
    { value: '20000', precision: 2, want: '20,000.00' },
    { value: '1234567.5', precision: 2, want: '1,234,567.50' },
    { value: '999', precision: 0, want: '999' },
    { value: '-4500.25', precision: 2, want: '-4,500.25' },
    { value: '', precision: 2, want: '' },
  ])('$value at $precision decimals reads $want', ({ value, precision, want }) => {
    expect(formatMoneyText(value, precision)).toBe(want)
  })
})

describe('MoneyInput prefix placement', () => {
  it('draws the currency inside the field at its left edge, with the amount right-aligned after it', () => {
    const { container } = render(<MoneyInput aria-label="Cash" value="" currency="KES" prefixPlacement="inside" onValueChange={vi.fn()} />)
    const prefix = screen.getByText('KES')
    expect(prefix.className).toContain('absolute')
    expect(prefix.className).toContain('left-3')
    expect(screen.getByRole('textbox', { name: 'Cash' }).className).toContain('pl-[50px]')
    expect(screen.getByRole('textbox', { name: 'Cash' }).className).toContain('text-[22px]')
    expect(container.querySelector('.border-r')).toBeNull()
    cleanup()
  })

  it('keeps the separate currency cell by default', () => {
    const { container } = render(<MoneyInput aria-label="Cash" value="" currency="KES" onValueChange={vi.fn()} />)
    expect(screen.getByText('KES').className).toContain('border-r')
    expect(screen.getByRole('textbox', { name: 'Cash' }).className).not.toContain('pl-[50px]')
    expect(container.querySelector('.absolute')).toBeNull()
    cleanup()
  })
})

describe('normalisePhone', () => {
  it.each([
    { typed: '0712 345 678', want: '+254712345678' },
    { typed: '712345678', want: '+254712345678' },
    { typed: '+254712345678', want: '+254712345678' },
    { typed: '0712-345-678', want: '+254712345678' },
    { typed: '0812345678', want: null },
    { typed: '07123', want: null },
    { typed: 'hello', want: null },
  ])('$typed stores $want', ({ typed, want }) => {
    expect(normalisePhone(typed)).toBe(want)
  })

  it.each([
    { value: '+254712345678', want: '712 345 678' },
    { value: '0712345678', want: '0712345678' },
    { value: '', want: '' },
  ])('stored $value shows $want on leave', ({ value, want }) => {
    expect(formatPhoneText(value)).toBe(want)
  })
})

function Controlled({ kind, initial, onChange, currency = 'KES', precision = 0 }: { kind?: 'money' | 'phone'; initial: string | null; onChange: (value: string | null) => void; currency?: string; precision?: number }) {
  const [value, setValue] = useState<string | null>(initial)
  return (
    <Field id="amount" label="Price" mark="required">
      <MoneyInput kind={kind} value={value} currency={currency} precision={precision} onValueChange={(next) => { setValue(next); onChange(next) }} />
    </Field>
  )
}

describe('MoneyInput', () => {
  afterEach(cleanup)

  it.each([
    { name: 'money uses the decimal keypad', kind: undefined, mode: 'decimal' },
    { name: 'phone uses the telephone keypad', kind: 'phone' as const, mode: 'tel' },
  ])('$name', ({ kind, mode }) => {
    render(<Controlled kind={kind} initial={null} onChange={() => undefined} />)
    expect(screen.getByRole('textbox', { name: /Price/ }).getAttribute('inputmode')).toBe(mode)
  })

  it('shows the currency in front and includes it in the accessible description', () => {
    render(<Controlled initial={null} onChange={() => undefined} />)
    const input = screen.getByRole('textbox', { name: /Price/ })
    expect(screen.getByText('KES')).toBeTruthy()
    expect(input.getAttribute('aria-describedby')).toContain('-prefix')
  })

  it('the phone prefix is +254', () => {
    render(<Controlled kind="phone" initial={null} onChange={() => undefined} />)
    expect(screen.getByText('+254')).toBeTruthy()
  })

  it('typing emits the decimal string and does not format while typing', () => {
    const onChange = vi.fn()
    render(<Controlled initial={null} onChange={onChange} />)
    const input = screen.getByRole('textbox', { name: /Price/ }) as HTMLInputElement
    fireEvent.change(input, { target: { value: '20000' } })
    expect(input.value).toBe('20000')
    expect(onChange).toHaveBeenLastCalledWith('20000')
  })

  it('formats with thousands separators on leave, and shows the raw number on focus again', () => {
    render(<Controlled initial="20000" onChange={() => undefined} />)
    const input = screen.getByRole('textbox', { name: /Price/ }) as HTMLInputElement
    expect(input.value).toBe('20,000')
    fireEvent.focus(input)
    expect(input.value).toBe('20000')
    fireEvent.blur(input)
    expect(input.value).toBe('20,000')
  })

  it('a lone separator is an error that names an example', () => {
    render(<Controlled initial={null} precision={2} onChange={() => undefined} />)
    const input = screen.getByRole('textbox', { name: /Price/ })
    fireEvent.focus(input)
    fireEvent.change(input, { target: { value: '.' } })
    fireEvent.blur(input)
    expect(screen.getByRole('alert').textContent).toBe(MONEY_ERROR)
    expect(input.getAttribute('aria-invalid')).toBe('true')
  })

  it('a phone number is stored as +254 and shown grouped on leave', () => {
    const onChange = vi.fn()
    render(<Controlled kind="phone" initial={null} onChange={onChange} />)
    const input = screen.getByRole('textbox', { name: /Price/ }) as HTMLInputElement
    fireEvent.focus(input)
    fireEvent.change(input, { target: { value: '0712 345 678' } })
    fireEvent.blur(input)
    expect(onChange).toHaveBeenLastCalledWith('+254712345678')
    expect(input.value).toBe('712 345 678')
  })

  it('an invalid phone number says what to type', () => {
    render(<Controlled kind="phone" initial={null} onChange={() => undefined} />)
    const input = screen.getByRole('textbox', { name: /Price/ })
    fireEvent.focus(input)
    fireEvent.change(input, { target: { value: '0812' } })
    fireEvent.blur(input)
    expect(screen.getByRole('alert').textContent).toBe(PHONE_ERROR)
  })
})
