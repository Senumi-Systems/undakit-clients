import { describe, expect, it } from 'vitest'
import { formatErrorTime, makeErrorCode } from './error-code'

describe('makeErrorCode', () => {
  it.each([
    { name: 'first alphabet letter for zero', random: 0, code: 'ERR-AAAA' },
    { name: 'last alphabet digit for max', random: 0.999, code: 'ERR-9999' },
  ])('$name', ({ random, code }) => {
    expect(makeErrorCode(() => random)).toBe(code)
  })

  it('uses four characters from the unambiguous alphabet', () => {
    expect(makeErrorCode()).toMatch(/^ERR-[A-HJ-NP-Z2-9]{4}$/)
  })
})

describe('formatErrorTime', () => {
  it('formats day, month and 24-hour time', () => {
    const text = formatErrorTime(new Date(2026, 10, 16, 11, 42))
    expect(text).toMatch(/16 Nov/)
    expect(text).toMatch(/11:42/)
  })
})
