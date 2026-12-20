import { describe, expect, it } from 'vitest'
import { decimalValue, exactDecimalText, formatDecimalText, nextDecimalText, pastedDecimalText } from './decimal-input'

describe('nextDecimalText', () => {
  const money = { precision: 2, allowNegative: true }
  it.each([
    ['', '1', money, '1'],
    ['1', '18', money, '18'],
    ['18', '180', money, '180'],
    ['007', '007', money, '7'],
    ['0', '00', money, '0'],
    ['1', '1.', money, '1.'],
    ['', '.', money, '.'],
    ['', '.5', money, '.5'],
    ['1.5', '1.55', money, '1.55'],
    ['1.55', '1.555', money, '1.55'],
    ['1.5', '1..5', money, '1.5'],
    ['1.5', '1.5.', money, '1.5'],
    ['12', '12a', money, '12'],
    ['12', '1e2', money, '12'],
    ['', '-', money, '-'],
    ['', '-5', { precision: 2, allowNegative: false }, ''],
    ['12', '1', money, '1'],
    ['1', '1.', { precision: 0, allowNegative: true }, '1'],
    ['12', '12.', { precision: 3, allowNegative: true }, '12.'],
    ['1.123', '1.1234', { precision: 3, allowNegative: true }, '1.123'],
  ])('%j -> %j', (previous, typed, opts, want) => {
    expect(nextDecimalText(previous, typed, opts)).toBe(want)
  })
})

describe('decimalValue', () => {
  it.each([
    ['', null], ['-', null], ['.', null], ['1.', '1'], ['.5', '0.5'], ['180', '180'], ['1.50', '1.50'],
    ['-0.00', '0.00'], ['-2.5', '-2.5'], ['12345678901234567.89', '12345678901234567.89'],
  ])('%j -> %j', (text, want) => expect(decimalValue(text)).toBe(want))
})

describe('pastedDecimalText', () => {
  it.each([
    ['180', '180'], [' 180.50 ', '180.50'], ['1,234.50', '1234.50'], ['1,234', '1234'], ['1,5', '1.5'],
    ['-12', '-12'], ['.5', '.5'], ['KES 180', null], ['1e3', null], ['', null],
  ])('%j -> %j', (pasted, want) => expect(pastedDecimalText(pasted)).toBe(want))
})

describe('formatDecimalText', () => {
  it.each([
    ['180', 2, 0, '180.00'], ['180.5', 2, 0, '180.50'], [180, 2, 0, '180.00'], [null, 2, 0, ''], ['', 2, 0, ''],
    ['180', 0, 0, '180'], ['180.5', 0, 0, '181'], ['1.005', 2, 0, '1.01'], ['0.004', 2, 0, '0.00'], ['-0.004', 2, 0, '0.00'],
    ['180', 3, 0, '180.000'], ['0.9999', 3, 0, '1.000'], ['-1.2345', 3, 0, '-1.235'],
    ['9007199254740993.10', 2, 0, '9007199254740993.10'],
    ['1.5', undefined, 2, '1.50'], ['1.12345', undefined, 2, '1.12345'],
  ])('%j precision %j -> %j', (value, precision, min, want) => {
    expect(formatDecimalText(value, precision as number | undefined, min as number)).toBe(want)
  })
})

describe('exactDecimalText', () => {
  it.each([
    ['120.50', '120.50'], [' 7 ', '7'], ['9007199254740993.10', '9007199254740993.10'], [0.1, '0.1'], [3, '3'],
    ['1e3', null], ['12,5', null], ['', null], [null, null], [Number.NaN, null], [1e21, null], ['-1', null],
  ])('%j -> %j', (input, expected) => expect(exactDecimalText(input)).toBe(expected))
})
