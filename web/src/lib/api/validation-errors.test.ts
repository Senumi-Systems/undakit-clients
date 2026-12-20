import { describe, expect, it } from 'vitest'
import { firstFailureMessage, mapValidationEntries, NOT_SAVED_MESSAGE, parseValidationEntries, validationSummary, VALIDATION_FALLBACK, type ValidationEntry } from './validation-errors'

const engineDetails = {
  fields: [
    { doctype: 'Kitchen Order', field: 'dining_table', type: 'LinkValidationError', message: 'The table you picked no longer exists. Choose another one.' },
    { doctype: 'Kitchen Order Line', field: 'menu_item', type: 'LinkValidationError', message: 'The menu item you picked no longer exists. Choose another one.' },
    { doctype: 'Kitchen Order', field: 'category', type: 'ValidationError', message: 'Choose one of the listed options for category.' },
    { doctype: 'Journal Entry', type: 'ValidationError', message: 'Debits and credits must be equal.' },
  ],
}

describe('parseValidationEntries', () => {
  it.each([
    ['no details', undefined, []],
    ['no fields list', { other: true }, []],
    ['a fields list that is not an array', { fields: 'nope' }, []],
    ['entries that are not objects are dropped', { fields: [null, 'x', 3] }, []],
    ['a missing message falls back to the standard line', { fields: [{ field: 'name' }] }, [{ doctype: undefined, field: 'name', message: VALIDATION_FALLBACK }]],
    ['a blank message falls back too', { fields: [{ field: 'name', message: '   ' }] }, [{ doctype: undefined, field: 'name', message: VALIDATION_FALLBACK }]],
    ['the Engine shape keeps doctype, field and message', engineDetails, [
      { doctype: 'Kitchen Order', field: 'dining_table', message: 'The table you picked no longer exists. Choose another one.' },
      { doctype: 'Kitchen Order Line', field: 'menu_item', message: 'The menu item you picked no longer exists. Choose another one.' },
      { doctype: 'Kitchen Order', field: 'category', message: 'Choose one of the listed options for category.' },
      { doctype: 'Journal Entry', field: undefined, message: 'Debits and credits must be equal.' },
    ]],
  ])('%s', (_name, details, want) => {
    expect(parseValidationEntries(details as Record<string, unknown> | undefined)).toEqual(want)
  })
})

describe('mapValidationEntries', () => {
  const fields = [
    { fieldname: 'dining_table', fieldtype: 'Link', options: 'Table' },
    { fieldname: 'category', fieldtype: 'Select' },
    { fieldname: 'items', fieldtype: 'Table', options: 'Kitchen Order Line' },
  ]
  const entries: ValidationEntry[] = [
    { doctype: 'Kitchen Order', field: 'dining_table', message: 'Table gone.' },
    { doctype: 'Kitchen Order Line', field: 'menu_item', message: 'Menu item gone.' },
    { doctype: 'Kitchen Order Line', message: 'Line rule.' },
    { doctype: 'Kitchen Order', field: 'category', message: 'Pick a category.' },
    { doctype: 'Journal Entry', message: 'Debits and credits must be equal.' },
    { doctype: 'Kitchen Order', field: 'unknown_field', message: 'Unknown field rule.' },
  ]

  it('puts parent fields on their field, child rows on the table, and the rest in the record messages', () => {
    expect(mapValidationEntries(entries, 'Kitchen Order', fields)).toEqual({
      fieldErrors: {
        dining_table: 'Table gone.',
        category: 'Pick a category.',
        items: 'Menu item gone. Line rule.',
      },
      recordMessages: ['Debits and credits must be equal.', 'Unknown field rule.'],
    })
  })

  it('joins a repeated message once', () => {
    const repeated = [{ doctype: 'Kitchen Order', field: 'category', message: 'Same.' }, { doctype: 'Kitchen Order', field: 'category', message: 'Same.' }]
    expect(mapValidationEntries(repeated, 'Kitchen Order', fields).fieldErrors).toEqual({ category: 'Same.' })
  })
})

describe('summary and leading message', () => {
  it.each([
    [[], VALIDATION_FALLBACK],
    [['Debits and credits must be equal.'], `${VALIDATION_FALLBACK} Debits and credits must be equal.`],
  ])('summary for %j', (records, want) => {
    expect(validationSummary(records)).toBe(want)
  })

  it('leads with the first validation message, else the failure message', () => {
    expect(firstFailureMessage({ message: 'validation failed', fields: engineFirst() })).toBe('The table you picked no longer exists. Choose another one.')
    expect(firstFailureMessage({ message: 'Please sign in to continue.', fields: [] })).toBe('Please sign in to continue.')
    expect(firstFailureMessage({ message: VALIDATION_FALLBACK, fields: [] })).toBe(NOT_SAVED_MESSAGE)
  })
})

function engineFirst(): ValidationEntry[] {
  return parseValidationEntries(engineDetails)
}
