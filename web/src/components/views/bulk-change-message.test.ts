import { describe, expect, it } from 'vitest'
import { bulkChangeSummary } from './bulk-change-message'

describe('bulkChangeSummary', () => {
  it.each([
    { name: 'one record names itself', count: 1, doctype: 'Sale', action: 'moved to Open', onlyRecord: 'S-0429', expected: 'S-0429 moved to Open' },
    { name: 'several records use the type label, pluralised', count: 3, doctype: 'Bill', action: 'moved to Open', onlyRecord: undefined, expected: '3 bills moved to Open' },
    { name: 'one record with no name falls back to the count', count: 1, doctype: 'Bill', action: 'moved to Open', onlyRecord: undefined, expected: '1 bill moved to Open' },
  ])('$name', ({ count, doctype, action, onlyRecord, expected }) => {
    expect(bulkChangeSummary(count, doctype, action, onlyRecord)).toBe(expected)
  })
})
