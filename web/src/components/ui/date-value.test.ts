import { describe, expect, it } from 'vitest'
import { format } from 'date-fns'
import { parseDateValue as parseValue } from './date-value'

describe('date value parsing', () => {
  it('renders API date values serialized as midnight UTC timestamps', () => {
    const date = parseValue('2026-10-01T00:00:00Z', 'date')

    expect(date).not.toBeNull()
    expect(format(date!, 'yyyy-MM-dd')).toBe('2026-10-01')
  })

  it('continues to accept date-only values', () => {
    const date = parseValue('2026-10-01', 'date')

    expect(date).not.toBeNull()
    expect(format(date!, 'yyyy-MM-dd')).toBe('2026-10-01')
  })

  it('rejects invalid calendar dates', () => {
    expect(parseValue('2026-02-30T00:00:00Z', 'date')).toBeNull()
  })
})
