// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { Combobox, type ComboboxOption, type ComboboxProps } from './combobox'

const options: ComboboxOption[] = [
  { value: 'c-1', label: 'Grace Wanjiku', detail: '0712 XXX XXX', keyNumber: '2,728' },
  { value: 'c-2', label: 'Hassan Abdi', detail: '0701 XXX XXX' },
  { value: 'c-3', label: 'Brian Odhiambo' },
]

function renderBox(props: Partial<ComboboxProps> = {}) {
  const handlers = {
    onQueryChange: vi.fn(),
    onSelect: vi.fn(),
  }
  const element = (
    <Combobox
      id="customer"
      label="Customer"
      options={options}
      displayValue=""
      query=""
      placeholder="Search name or phone"
      {...handlers}
      {...props}
    />
  )
  render(element)
  return handlers
}

describe('Combobox', () => {
  afterEach(cleanup)

  it.each([
    { name: 'the box is a text input with the combobox role', check: () => screen.getByRole('combobox').getAttribute('aria-autocomplete') === 'list' },
    { name: 'the placeholder says what you can search by', check: () => screen.getByRole('combobox').getAttribute('placeholder') === 'Search name or phone' },
    { name: 'the box is closed until it is focused', check: () => screen.getByRole('combobox').getAttribute('aria-expanded') === 'false' },
  ])('$name', ({ check }) => {
    renderBox()
    expect(check()).toBe(true)
  })

  it('focus opens the list with one row per option', () => {
    renderBox()
    fireEvent.focus(screen.getByRole('combobox'))
    const rows = screen.getAllByRole('option')
    expect(rows.map((row) => row.textContent?.replace(/\s+/g, ' ').trim())).toEqual([
      'GWGrace Wanjiku0712 XXX XXX2,728',
      'HAHassan Abdi0701 XXX XXX',
      'BOBrian Odhiambo',
    ])
    expect(screen.getByRole('combobox').getAttribute('aria-expanded')).toBe('true')
  })

  it('typed letters are marked in the name', () => {
    renderBox({ query: 'has', options: [options[1]] })
    fireEvent.focus(screen.getByRole('combobox'))
    expect(screen.getByRole('option').querySelector('mark')?.textContent).toBe('Has')
  })

  it.each([
    { presses: 2, key: 'ArrowDown', to: 2 },
    { presses: 3, key: 'ArrowDown', to: 2 },
    { presses: 2, key: 'ArrowUp', to: 0 },
    { presses: 1, key: 'ArrowUp', to: 0 },
  ])('after $presses ArrowDown, $key lands on row $to', ({ presses, key, to }) => {
    renderBox({ query: 'a' })
    const box = screen.getByRole('combobox')
    fireEvent.focus(box)
    for (let step = 0; step < presses; step++) fireEvent.keyDown(box, { key: 'ArrowDown' })
    fireEvent.keyDown(box, { key })
    expect(box.getAttribute('aria-activedescendant')).toBe(`customer-listbox-${to}`)
  })

  it('Enter picks the active row and Escape closes the list', () => {
    const { onSelect, onQueryChange } = renderBox({ query: 'a' })
    const box = screen.getByRole('combobox')
    fireEvent.focus(box)
    fireEvent.keyDown(box, { key: 'ArrowDown' })
    fireEvent.keyDown(box, { key: 'ArrowDown' })
    fireEvent.keyDown(box, { key: 'Enter' })
    expect(onSelect).toHaveBeenCalledWith(options[1])
    fireEvent.focus(box)
    fireEvent.keyDown(box, { key: 'Escape' })
    expect(onQueryChange).toHaveBeenLastCalledWith('')
    expect(screen.queryByRole('listbox')).toBeNull()
  })

  it('a mouse pick selects the row', () => {
    const { onSelect } = renderBox()
    fireEvent.focus(screen.getByRole('combobox'))
    fireEvent.click(screen.getByRole('option', { name: /Brian Odhiambo/ }))
    expect(onSelect).toHaveBeenCalledWith(options[2])
  })

  it('no match offers to add the typed text when creating is allowed', () => {
    const onCreate = vi.fn()
    renderBox({ options: [], query: 'Amina', noun: 'customer', onCreate })
    fireEvent.focus(screen.getByRole('combobox'))
    expect(screen.getByRole('status').textContent).toContain('No customer called “Amina”.')
    fireEvent.click(screen.getByRole('button', { name: 'Add “Amina” as a new customer' }))
    expect(onCreate).toHaveBeenCalledWith('Amina')
  })

  it('no match without creating shows only the status line', () => {
    renderBox({ options: [], query: 'Amina', noun: 'customer' })
    fireEvent.focus(screen.getByRole('combobox'))
    expect(screen.queryByRole('button', { name: /Add/ })).toBeNull()
    expect(screen.getByRole('status').textContent).toContain('No customer called “Amina”.')
  })

  it('the box has no up/down chevron, only the clear button when a value is picked', () => {
    renderBox({ displayValue: '' })
    expect(document.querySelector('svg')).toBeNull()
  })

  it('a picked value puts the clear button at the right edge', () => {
    renderBox({ displayValue: 'Grace Wanjiku', onClear: vi.fn() })
    expect(screen.getByRole('button', { name: 'Clear Customer' }).className).toContain('right-2')
  })

  it('a picked value shows its name and a clear button', () => {
    const onClear = vi.fn()
    renderBox({ displayValue: 'Grace Wanjiku', onClear })
    expect((screen.getByRole('combobox') as HTMLInputElement).value).toBe('Grace Wanjiku')
    fireEvent.click(screen.getByRole('button', { name: 'Clear Customer' }))
    expect(onClear).toHaveBeenCalledTimes(1)
  })
})

describe('Combobox list placement', () => {
  afterEach(cleanup)

  it('is drawn in the body and picks a row on click without closing first', () => {
    const { onSelect } = renderBox()
    fireEvent.focus(screen.getByRole('combobox'))
    const listbox = screen.getByRole('listbox', { name: 'Customer' })
    expect(listbox.parentElement?.parentElement).toBe(document.body)
    fireEvent.mouseDown(screen.getByRole('option', { name: /Hassan Abdi/ }))
    fireEvent.click(screen.getByRole('option', { name: /Hassan Abdi/ }))
    expect(onSelect).toHaveBeenCalledWith(options[1])
  })

  it('closes on a press outside the box and the list', () => {
    renderBox()
    fireEvent.focus(screen.getByRole('combobox'))
    expect(screen.getByRole('combobox').getAttribute('aria-expanded')).toBe('true')
    fireEvent.mouseDown(document.body)
    expect(screen.getByRole('combobox').getAttribute('aria-expanded')).toBe('false')
  })
})
