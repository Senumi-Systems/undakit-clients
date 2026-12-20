import { describe, expect, it } from 'vitest'
import { displayValue, formToInput, hasInputErrors, queryColumns, schemaToFields, validateInput } from './published-form'

const journalSchema = {
  type: 'object',
  required: ['posting_date', 'lines'],
  properties: {
    posting_date: { type: 'string', format: 'date', title: 'Posting date' },
    memo: { type: 'string' },
    currency: { type: 'string', enum: ['KES', 'USD'] },
    lines: { type: 'array', items: { type: 'object', required: ['account'], properties: { account: { type: 'string' }, debit: { type: 'number' }, credit: { type: 'number' } } } },
    approved: { type: 'boolean' },
    period: { type: 'integer' },
    customer: { type: 'object', 'x-undakit-reference': { kind: 'business_ref', resource_type: 'customer', capability_name: 'crm.customers.read' } },
  },
}

describe('published schema forms', () => {
  it('maps schema properties onto DocType field types', () => {
    const fields = schemaToFields(journalSchema)
    expect(fields.map((field) => [field.fieldname, field.fieldtype, field.reqd])).toEqual([
      ['posting_date', 'Date', true],
      ['memo', 'Data', false],
      ['currency', 'Select', false],
      ['lines', 'Table', true],
      ['approved', 'Check', false],
      ['period', 'Int', false],
      ['customer', 'Link', false],
    ])
    expect(fields[0].label).toBe('Posting date')
    expect(fields[2].options).toBe('KES\nUSD')
    expect(fields[3].child_fields?.map((field) => [field.fieldname, field.fieldtype])).toEqual([['account', 'Data'], ['debit', 'Currency'], ['credit', 'Currency']])
    expect(fields[6].reference_rule).toEqual({ kind: 'business_ref', resource_type: 'customer', capability_name: 'crm.customers.read' })
  })

  it('coerces form values into the operation input and drops empty optionals', () => {
    const fields = schemaToFields(journalSchema)
    expect(formToInput(fields, {
      posting_date: '2026-11-05', memo: '', currency: 'KES', period: '11', approved: true,
      lines: [{ account: 'Cash', debit: '1500', credit: '' }, { account: 'Sales', credit: '1500' }, {}],
    })).toEqual({
      posting_date: '2026-11-05', currency: 'KES', period: 11, approved: true,
      lines: [{ account: 'Cash', debit: 1500 }, { account: 'Sales', credit: 1500 }],
    })
  })

  it('validates required fields and child rows from the schema', () => {
    const fields = schemaToFields(journalSchema)
    const errors = validateInput(fields, { lines: [{ debit: 'abc' }] })
    expect(errors.fields).toMatchObject({ posting_date: 'Posting date is required' })
    expect(errors.rows.lines[0]).toEqual({ account: 'Account is required', debit: 'Debit must be a number' })
    expect(hasInputErrors(validateInput(fields, { posting_date: '2026-11-05', lines: [{ account: 'Cash' }] }))).toBe(false)
  })

  it('types query columns from the row schema or the sample row', () => {
    const columns = queryColumns(['entry_id', 'posting_date', 'total_debit', 'status'], undefined, { entry_id: 'JE-1', posting_date: '2026-11-01', total_debit: 1250000, status: 'posted' })
    expect(columns.map((field) => field.fieldtype)).toEqual(['Data', 'Date', 'Currency', 'Select'])
    expect(displayValue(columns[2], 1250000, 'KES')).toMatch(/1,250,000/)
  })
})

describe('queryColumns decimal strings', () => {
  it('types Engine decimal strings as money or quantity and ISO strings as datetimes', () => {
    const columns = queryColumns(['barcode', 'price', 'quantity', 'creation'], undefined, { barcode: '6001000000080', price: '50.000000000', quantity: '48.000000000', creation: '2026-11-05T22:58:56Z' })
    expect(Object.fromEntries(columns.map((c) => [c.fieldname, c.fieldtype]))).toEqual({ barcode: 'Data', price: 'Currency', quantity: 'Float', creation: 'Datetime' })
  })
  it('prefers the sample value over an untyped ({}) schema property', () => {
    const columns = queryColumns(['total', 'status'], { properties: { total: {}, status: {} } }, { total: '130.000000000', status: 'Paid' })
    expect(Object.fromEntries(columns.map((c) => [c.fieldname, c.fieldtype]))).toEqual({ total: 'Currency', status: 'Data' })
  })
})
