import { describe, expect, it } from 'vitest'
import { filterEntries, flatChoices, stepIndex, typeAheadIndex, type Choice, type Entry } from './select-model'

const choice = (label: string, disabled = false): Choice => ({ value: label.toLowerCase(), label, disabled })
const CHOICES: Choice[] = [choice('Alpha'), choice('Bravo', true), choice('Charlie'), choice('Delta')]

describe('stepIndex', () => {
  it.each([
    { name: 'next skips a disabled choice', from: 0, step: 'next' as const, want: 2 },
    { name: 'next clamps at the last choice', from: 3, step: 'next' as const, want: 3 },
    { name: 'previous skips a disabled choice', from: 2, step: 'previous' as const, want: 0 },
    { name: 'previous clamps at the first choice', from: 0, step: 'previous' as const, want: 0 },
    { name: 'first is the first enabled choice', from: 3, step: 'first' as const, want: 0 },
    { name: 'last is the last enabled choice', from: 0, step: 'last' as const, want: 3 },
    { name: 'next from nothing chosen is the first enabled', from: -1, step: 'next' as const, want: 0 },
  ])('$name', ({ from, step, want }) => {
    expect(stepIndex(CHOICES, from, step)).toBe(want)
  })

  it('returns -1 when every choice is disabled', () => {
    expect(stepIndex([choice('Only', true)], 0, 'first')).toBe(-1)
  })
})

describe('typeAheadIndex', () => {
  it.each([
    { name: 'a letter finds the next choice that starts with it', typed: 'c', from: 0, want: 2 },
    { name: 'a repeated letter cycles past the current choice', typed: 'd', from: 3, want: 3 },
    { name: 'a longer word can start on the current choice', typed: 'al', from: 0, want: 0 },
    { name: 'a disabled choice is never picked', typed: 'b', from: 0, want: -1 },
    { name: 'no match is -1', typed: 'z', from: 0, want: -1 },
    { name: 'nothing typed is -1', typed: '', from: 0, want: -1 },
  ])('$name', ({ typed, from, want }) => {
    expect(typeAheadIndex(CHOICES, typed, from)).toBe(want)
  })
})

describe('filterEntries', () => {
  const entries: Entry[] = [
    { kind: 'choice', choice: choice('Open') },
    { kind: 'group', label: 'Supplier', choices: [choice('Town Nairobi'), choice('Kisumu')] },
  ]

  it.each([
    { name: 'an empty search keeps everything', search: '', want: ['Open', 'Town Nairobi', 'Kisumu'] },
    { name: 'the search ignores case and spaces at the ends', search: '  NAIROBI ', want: ['Town Nairobi'] },
    { name: 'a group with no match is dropped', search: 'open', want: ['Open'] },
    { name: 'no match leaves nothing', search: 'zzz', want: [] },
  ])('$name', ({ search, want }) => {
    expect(flatChoices(filterEntries(entries, search)).map((item) => item.label)).toEqual(want)
  })
})
