// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { renderToStaticMarkup } from 'react-dom/server'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { RadioGroup, type RadioOption } from './radio-group'

const options: RadioOption[] = [
  { value: 'cash', label: 'Cash', hint: 'Paid at the till' },
  { value: 'mpesa', label: 'M-Pesa' },
  { value: 'card', label: 'Card', disabled: true },
]

describe('RadioGroup', () => {
  afterEach(cleanup)

  it.each([
    { name: 'is a fieldset with the legend as its label', token: '<fieldset' },
    { name: 'rows are at least 40px and 44px on touch', token: 'touch:min-h-11' },
    { name: 'the radio is an 18px circle with the control line border', token: 'size-[18px]' },
    { name: 'the selected radio draws the 8px ink dot', token: 'checked:bg-[radial-gradient(circle,var(--ws-ink)_4px,transparent_4.5px)]' },
    { name: 'the selected row takes the ink border and selection fill', token: 'border-ws-ink bg-ws-sel' },
    { name: 'keyboard focus draws the ink outline with no halo', token: 'focus-visible:outline-ws-ink' },
  ])('$name', ({ token }) => {
    expect(renderToStaticMarkup(<RadioGroup legend="Paid by" options={options} value="cash" onValueChange={() => undefined} />)).toContain(token)
  })

  it.each([
    { size: 'default' as const, token: 'min-h-10' },
    { size: 'large' as const, token: 'min-h-12' },
  ])('rows of size $size are $token', ({ size, token }) => {
    expect(renderToStaticMarkup(<RadioGroup legend="Paid by" options={options} value="cash" onValueChange={() => undefined} size={size} />)).toContain(token)
  })

  it('names the group by its legend and marks the chosen option', () => {
    render(<RadioGroup legend="Paid by" name="pay" options={options} value="mpesa" onValueChange={() => undefined} />)
    expect(screen.getByRole('group', { name: 'Paid by' })).toBeTruthy()
    expect((screen.getByRole('radio', { name: 'M-Pesa' }) as HTMLInputElement).checked).toBe(true)
    expect((screen.getByRole('radio', { name: /Cash/ }) as HTMLInputElement).checked).toBe(false)
  })

  it('reports the picked value', () => {
    const onValueChange = vi.fn()
    render(<RadioGroup legend="Paid by" name="pay" options={options} value="cash" onValueChange={onValueChange} />)
    fireEvent.click(screen.getByRole('radio', { name: 'M-Pesa' }))
    expect(onValueChange).toHaveBeenCalledWith('mpesa')
  })

  it('disables an option that is marked disabled', () => {
    render(<RadioGroup legend="Paid by" name="pay" options={options} value="cash" onValueChange={() => undefined} />)
    expect((screen.getByRole('radio', { name: /Card/ }) as HTMLInputElement).disabled).toBe(true)
  })
})
