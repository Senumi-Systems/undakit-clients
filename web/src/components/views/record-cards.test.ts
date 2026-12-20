import { describe, expect, it } from 'vitest'
import { cardInitials, cardLayout } from './record-cards'

const types: Record<string, string> = { balance: 'Currency', phone: 'Data', group: 'Link', status: 'Select', last_visit: 'Date' }
const typeOf = (column: string) => types[column]

describe('cardLayout', () => {
  it.each([
    {
      name: 'the first two details after the title, and the first currency as the amount',
      columns: ['name', 'phone', 'group', 'balance', 'last_visit'],
      facts: ['phone', 'group'],
      amount: 'balance',
    },
    {
      name: 'leaves the status column out of the facts',
      columns: ['name', 'status', 'phone', 'group'],
      facts: ['phone', 'group'],
      amount: undefined,
      statusField: 'status',
    },
    {
      name: 'leaves the amount out of the facts even when it comes first',
      columns: ['name', 'balance', 'phone', 'group'],
      facts: ['phone', 'group'],
      amount: 'balance',
    },
    {
      name: 'shows one fact when only one detail is visible',
      columns: ['name', 'phone'],
      facts: ['phone'],
      amount: undefined,
    },
    {
      name: 'shows only the title when nothing else is visible',
      columns: ['name'],
      facts: [],
      amount: undefined,
    },
  ])('$name', ({ columns, facts, amount, statusField }) => {
    expect(cardLayout(columns, typeOf, 'name', statusField)).toEqual({ facts, amount })
  })
})

describe('cardInitials', () => {
  it.each([
    { title: 'Grace Wanjiku', expected: 'GW' },
    { title: 'peter mwangi kamau', expected: 'PM' },
    { title: 'SAL-0001', expected: 'S' },
    { title: '  ', expected: '?' },
    { title: '', expected: '?' },
  ])('$title gives $expected', ({ title, expected }) => {
    expect(cardInitials(title)).toBe(expected)
  })
})
