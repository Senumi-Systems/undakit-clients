import { describe, expect, it } from 'vitest'
import { formatSortLevels, nextSortLevels, parseSortLevels, sortButtonLabel, sortDirectionOptions, sortIndicator, type SortLevel } from './record-sort'

describe('parseSortLevels and formatSortLevels', () => {
  it.each([
    ['', []],
    ['amount DESC', [{ key: 'amount', dir: 'desc' }]],
    ['group asc, amount desc', [{ key: 'group', dir: 'asc' }, { key: 'amount', dir: 'desc' }]],
    ['a ASC, b DESC, c ASC, d DESC', [{ key: 'a', dir: 'asc' }, { key: 'b', dir: 'desc' }, { key: 'c', dir: 'asc' }]],
    ['amount sideways, , group ASC', [{ key: 'group', dir: 'asc' }]],
  ])('parses %j', (orderBy, levels) => {
    expect(parseSortLevels(orderBy)).toEqual(levels)
  })

  it('formats levels back into the list API order', () => {
    expect(formatSortLevels([{ key: 'group', dir: 'asc' }, { key: 'amount', dir: 'desc' }])).toBe('group ASC, amount DESC')
    expect(formatSortLevels([])).toBe('')
  })
})

describe('sortDirectionOptions', () => {
  it.each([
    ['Currency', ['Low to high', 'High to low']],
    ['Int', ['Low to high', 'High to low']],
    ['Date', ['Newest first', 'Oldest first']],
    ['Datetime', ['Newest first', 'Oldest first']],
    ['Data', ['A to Z', 'Z to A']],
    [undefined, ['A to Z', 'Z to A']],
  ])('%s reads as %j', (fieldtype, labels) => {
    expect(sortDirectionOptions(fieldtype).map((option) => option.label)).toEqual(labels)
  })
})

describe('sortIndicator', () => {
  const levels = [{ key: 'group', dir: 'asc' as const }, { key: 'amount', dir: 'desc' as const }]
  it.each([
    ['group', { dir: 'asc', level: 1 }],
    ['amount', { dir: 'desc', level: 2 }],
    ['phone', null],
  ])('%s', (key, expected) => {
    expect(sortIndicator(levels, key)).toEqual(expected)
  })
})

describe('sortButtonLabel', () => {
  const label = (key: string) => ({ amount: 'Owes', group: 'Group' })[key] ?? key
  it.each([
    [[], 'Sort'],
    [[{ key: 'amount', dir: 'desc' as const }], 'Sort: Owes'],
    [[{ key: 'group', dir: 'asc' as const }], 'Sort: Group'],
    [[{ key: 'group', dir: 'asc' as const }, { key: 'amount', dir: 'desc' as const }], 'Sorted by 2'],
    [[{ key: 'group', dir: 'asc' as const }, { key: 'amount', dir: 'desc' as const }, { key: 'group', dir: 'asc' as const }], 'Sorted by 3'],
  ])('%j reads as %s', (levels, text) => {
    expect(sortButtonLabel(levels, label)).toBe(text)
  })
})

describe('nextSortLevels (header Enter and Shift+Enter)', () => {
  const one: SortLevel[] = [{ key: 'owes', dir: 'desc' }]
  const three: SortLevel[] = [{ key: 'a', dir: 'asc' }, { key: 'b', dir: 'asc' }, { key: 'c', dir: 'asc' }]
  it.each([
    ['Enter on an unsorted column sorts it ascending alone', [] as SortLevel[], 'name', false, [{ key: 'name', dir: 'asc' }]],
    ['Enter on the sorted column flips it', one, 'owes', false, [{ key: 'owes', dir: 'asc' }]],
    ['Enter on another column replaces the sort', one, 'name', false, [{ key: 'name', dir: 'asc' }]],
    ['Shift+Enter appends a new level', one, 'name', true, [{ key: 'owes', dir: 'desc' }, { key: 'name', dir: 'asc' }]],
    ['Shift+Enter on a level flips only that level', one, 'owes', true, [{ key: 'owes', dir: 'asc' }]],
    ['Shift+Enter stops at three levels', three, 'd', true, three],
  ])('%s', (_, levels, key, additive, expected) => {
    expect(nextSortLevels(levels, key, additive)).toEqual(expected)
  })
})
