// @vitest-environment jsdom
import { useState } from 'react'
import { afterEach, describe, expect, it } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { DecimalInput } from './DecimalInput'

afterEach(cleanup)

function Harness({ precision = 2, initial = null, allowNegative = true }: { precision?: number; initial?: string | null; allowNegative?: boolean }) {
  const [value, setValue] = useState<string | null>(initial)
  return (
    <>
      <DecimalInput aria-label="Amount" value={value} precision={precision} minFraction={precision} allowNegative={allowNegative} onValueChange={setValue} />
      <output data-testid="state">{value === null ? 'null' : JSON.stringify(value)}</output>
    </>
  )
}

const box = () => screen.getByLabelText('Amount') as HTMLInputElement
const state = () => screen.getByTestId('state').textContent

describe('DecimalInput typing', () => {
  it.each([
    ['180', 2, '180', '"180"'],
    ['360', 2, '360', '"360"'],
    ['12.5', 2, '12.5', '"12.5"'],
    ['1.', 2, '1.', '"1"'],
    ['.5', 2, '.5', '"0.5"'],
    ['007', 2, '7', '"7"'],
    ['1.999', 2, '1.99', '"1.99"'],
    ['1.5.5', 2, '1.55', '"1.55"'],
    ['180.', 0, '180', '"180"'],
    ['1.2345', 3, '1.234', '"1.234"'],
    ['-45', 2, '-45', '"-45"'],
    ['-', 2, '-', 'null'],
    ['abc1e2', 2, '12', '"12"'],
  ])('typing %j (precision %i) keeps %j', async (keys, precision, shown, emitted) => {
    const user = userEvent.setup()
    render(<Harness precision={precision} />)
    await user.type(box(), keys)
    expect(box().value).toBe(shown)
    expect(state()).toBe(emitted)
  })

  it('never reformats under the caret and formats only on blur', async () => {
    const user = userEvent.setup()
    render(<Harness />)
    await user.click(box())
    const seen: string[] = []
    for (const key of ['1', '8', '0']) {
      await user.keyboard(key)
      seen.push(box().value)
    }
    expect(seen).toEqual(['1', '18', '180'])
    await user.tab()
    expect(box().value).toBe('180.00')
    expect(state()).toBe('"180"')
  })

  it('backspace edits the typed text and clearing emits null', async () => {
    const user = userEvent.setup()
    render(<Harness />)
    await user.type(box(), '12.50')
    await user.keyboard('{Backspace}')
    expect(box().value).toBe('12.5')
    await user.keyboard('{Backspace}{Backspace}{Backspace}{Backspace}')
    expect(box().value).toBe('')
    expect(state()).toBe('null')
  })

  it('selects the existing amount on focus so typing replaces it', async () => {
    const user = userEvent.setup()
    render(<Harness initial="0.00" />)
    expect(box().value).toBe('0.00')
    await user.tab()
    await user.keyboard('180')
    expect(box().value).toBe('180')
    expect(state()).toBe('"180"')
  })

  it('rejects negatives when the field forbids them', async () => {
    const user = userEvent.setup()
    render(<Harness allowNegative={false} />)
    await user.type(box(), '-5')
    expect(box().value).toBe('5')
  })

  it.each([
    ['180', '180', '"180"'],
    ['1,234.50', '1234.50', '"1234.50"'],
    ['KES 180', '', 'null'],
  ])('paste %j', async (pasted, shown, emitted) => {
    const user = userEvent.setup()
    render(<Harness />)
    await user.click(box())
    await user.paste(pasted)
    expect(box().value).toBe(shown)
    expect(state()).toBe(emitted)
  })

  it('shows stored decimals padded to the currency precision', () => {
    render(<Harness precision={3} initial="9.5" />)
    expect(box().value).toBe('9.500')
  })
})
