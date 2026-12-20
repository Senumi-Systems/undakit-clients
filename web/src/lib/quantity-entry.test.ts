import { describe, expect, it } from 'vitest'
import { applyKey, entryQuantity } from './quantity-entry'

const type = (keys: string[], start = '') => keys.reduce(applyKey, start)

describe('quantity keypad entry', () => {
  it('builds digits, one decimal point and backspace', () => {
    expect(type(['1', '2', '.', '5'])).toBe('12.5')
    expect(type(['1', '.', '5', '.', '2'])).toBe('1.52')
    expect(type(['.', '5'])).toBe('0.5')
    expect(type(['1', '2', 'back'])).toBe('1')
    expect(type(['0', '0', '7'])).toBe('7')
    expect(type(['clear'], '9')).toBe('')
  })

  it('caps the length so a stray hold cannot overflow', () => {
    expect(type(Array(20).fill('9')).length).toBe(9)
  })

  it('parses the entry without losing precision and treats blank as zero', () => {
    expect(entryQuantity('12.5')).toBe(12.5)
    expect(entryQuantity('')).toBe(0)
    expect(entryQuantity('.')).toBe(0)
  })
})
