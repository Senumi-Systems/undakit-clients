// @vitest-environment jsdom
import { useState } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Input } from './input'

afterEach(cleanup)

function Search({ onClear, onChange }: { onClear?: () => void; onChange?: (value: string) => void }) {
  const [value, setValue] = useState('Wanjiru')
  return (
    <Input
      search
      aria-label="Search customers"
      value={value}
      onChange={(event) => { setValue(event.target.value); onChange?.(event.target.value) }}
      onClear={onClear}
    />
  )
}

describe('search Input clear button', () => {
  it('hides the native cancel button so only the drawn clear button shows', () => {
    render(<Input search aria-label="Search" value="Wanjiru" onChange={() => undefined} />)
    expect(screen.getByRole('searchbox').className).toContain('[&::-webkit-search-cancel-button]:appearance-none')
    expect(screen.getAllByRole('button', { name: 'Clear' })).toHaveLength(1)
  })

  it.each([
    ['with a value', 'Wanjiru', true],
    ['empty', '', false],
  ])('is shown %s: %s', (_, value, shown) => {
    render(<Input search aria-label="Search" value={value} onChange={() => undefined} />)
    expect(screen.queryByRole('button', { name: 'Clear' }) !== null).toBe(shown)
  })

  it('empties the value through onChange, calls onClear, and returns focus to the input', async () => {
    const user = userEvent.setup()
    const onClear = vi.fn()
    const onChange = vi.fn()
    render(<Search onClear={onClear} onChange={onChange} />)
    await user.click(screen.getByRole('button', { name: 'Clear' }))
    expect(onChange).toHaveBeenLastCalledWith('')
    expect(onClear).toHaveBeenCalledTimes(1)
    expect((screen.getByLabelText('Search customers') as HTMLInputElement).value).toBe('')
    expect(document.activeElement).toBe(screen.getByLabelText('Search customers'))
    expect(screen.queryByRole('button', { name: 'Clear' })).toBeNull()
  })

  it('clears without onClear', async () => {
    const user = userEvent.setup()
    const onChange = vi.fn()
    render(<Search onChange={onChange} />)
    await user.click(screen.getByRole('button', { name: 'Clear' }))
    expect(onChange).toHaveBeenLastCalledWith('')
  })
})

describe('search Input classes', () => {
  it('puts className on the wrapper and inputClassName on the input', () => {
    render(<Input search aria-label="Search" value="a" onChange={() => undefined} className="w-64" inputClassName="pl-9 h-12" />)
    const input = screen.getByLabelText('Search')
    expect(input.parentElement?.className).toContain('w-64')
    expect(input.className).toContain('h-12')
    expect(input.className).not.toContain('w-64')
  })

  it('keeps className on the input for a plain Input', () => {
    render(<Input aria-label="Name" className="w-64" />)
    expect(screen.getByLabelText('Name').className).toContain('w-64')
  })
})
