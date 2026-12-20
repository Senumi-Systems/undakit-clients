// @vitest-environment jsdom
import { useState } from 'react'
import { afterEach, describe, expect, it } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { FieldRenderer } from './FieldRenderer'
import { makeField } from '@/lib/published-form'

afterEach(cleanup)

function Harness({ fieldtype, precision }: { fieldtype: 'Currency' | 'Float'; precision?: number }) {
  const [value, setValue] = useState<unknown>(null)
  const field = makeField('price', fieldtype, { label: 'Price', ...(precision == null ? {} : { precision }) })
  return (
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <FieldRenderer field={field} value={value} onChange={(_, next) => setValue(next)} disabled={false} />
      <output data-testid="state">{JSON.stringify(value)}</output>
    </QueryClientProvider>
  )
}

describe('Currency and Float fields accept per-key typing', () => {
  it.each([
    ['Currency', undefined, '180', '180', '"180"'],
    ['Currency', undefined, '360', '360', '"360"'],
    ['Currency', 0, '1250', '1250', '"1250"'],
    ['Currency', 3, '1.2345', '1.234', '"1.234"'],
    ['Float', undefined, '2.5', '2.5', '2.5'],
    ['Float', undefined, '10.125', '10.125', '10.125'],
  ] as const)('%s precision %s typing %s', async (fieldtype, precision, keys, shown, emitted) => {
    const user = userEvent.setup()
    render(<Harness fieldtype={fieldtype} precision={precision} />)
    const input = screen.getByLabelText(/^Price/) as HTMLInputElement
    await user.type(input, keys)
    expect(input.value).toBe(shown)
    expect(screen.getByTestId('state').textContent).toBe(emitted)
  })
})
