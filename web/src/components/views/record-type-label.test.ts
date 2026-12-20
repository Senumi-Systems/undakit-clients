import { describe, expect, it } from 'vitest'
import { recordNoun, recordTypePlural } from './record-type-label'

describe('recordTypePlural', () => {
  it.each([
    ['Customer', 'Customers'],
    ['Bill', 'Bills'],
    ['Supplier Invoice', 'Supplier Invoices'],
    ['Register', 'Registers'],
    ['Category', 'Categories'],
    ['Tax Class', 'Tax Classes'],
    ['', 'Records'],
  ])('%j is named %j', (doctype, plural) => {
    expect(recordTypePlural(doctype)).toBe(plural)
  })
})

describe('recordNoun', () => {
  it.each([
    [1, 'customer'],
    [0, 'customers'],
    [2, 'customers'],
    [12480, 'customers'],
  ])('count %i reads "%s"', (count, noun) => {
    expect(recordNoun('Customer', count)).toBe(noun)
  })
})
