import { describe, expect, it } from 'vitest'
import type { MetricPart } from '@/lib/api/insights'
import { formulaOf, partSign } from './made-of-model'

const labels: Record<string, string> = { sales: 'Sales', refunds: 'Refunds', receipts: 'Receipts' }
const labelOf = (metric: string) => labels[metric] ?? metric

describe('formulaOf', () => {
  it.each([
    { name: 'a difference reads as an equation with minus', label: 'Net sales', parts: [{ metric: 'sales', sign: '+' }, { metric: 'refunds', sign: '-' }], text: 'Net sales = Sales − Refunds' },
    { name: 'a ratio reads divided by', label: 'Average sale', parts: [{ metric: 'sales', role: 'numerator' }, { metric: 'receipts', role: 'denominator' }], text: 'Average sale = Sales ÷ Receipts' },
    { name: 'a sum with no signs reads plus', label: 'Total', parts: [{ metric: 'sales' }, { metric: 'refunds' }], text: 'Total = Sales + Refunds' },
    { name: 'no parts has no formula', label: 'Sales', parts: [] as MetricPart[], text: undefined },
    { name: 'a ratio without a denominator has no formula', label: 'Average sale', parts: [{ metric: 'sales', role: 'numerator' }], text: undefined },
  ])('$name', ({ label, parts, text }) => {
    expect(formulaOf(label, parts, labelOf)).toBe(text)
  })
})

describe('partSign', () => {
  it.each([
    { name: 'the first part has no sign', part: { metric: 'sales', sign: '+' }, index: 0, text: '' },
    { name: 'a minus term', part: { metric: 'refunds', sign: '-' }, index: 1, text: '−' },
    { name: 'a plus term', part: { metric: 'refunds', sign: '+' }, index: 1, text: '+' },
    { name: 'a numerator has no sign', part: { metric: 'sales', role: 'numerator' }, index: 0, text: '' },
    { name: 'a denominator is divided', part: { metric: 'receipts', role: 'denominator' }, index: 1, text: '÷' },
  ])('$name', ({ part, index, text }) => {
    expect(partSign(part, index)).toBe(text)
  })
})
