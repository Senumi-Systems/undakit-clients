import { describe, expect, it } from 'vitest'
import { applyTenantCurrencyDefaults, blankDateDefault, blankDateDefaults, buildDefaultFormData, buildFormSections, isFieldVisible, requiredFieldError, resolveNewRecordLabel } from './form-runtime'
import type { Field } from '@/types/undakit'

const field = (fieldname: string, fieldtype: Field['fieldtype'], defaultValue: string): Field => ({
  fieldname,
  fieldtype,
  label: fieldname,
  options: '',
  reqd: false,
  unique: false,
  default: defaultValue,
  hidden: false,
  read_only: false,
  bold: false,
  in_list_view: false,
  in_standard_filter: false,
  search_index: false,
  description: '',
  depends_on: '',
  mandatory_depends_on: '',
  constraints: null,
  renamed_from: '',
})

describe('buildDefaultFormData', () => {
  it('coerces schema defaults into form values', () => {
    expect(buildDefaultFormData([
      field('status', 'Select', 'Draft'),
      field('tax_rate', 'Percent', '16'),
      field('active', 'Check', '1'),
    ])).toEqual({ status: 'Draft', tax_rate: 16, active: true })
  })

  it('supports a date default without hard-coding a date', () => {
    const value = buildDefaultFormData([field('posting_date', 'Date', 'today')]).posting_date
    expect(value).toMatch(/^\d{4}-\d{2}-\d{2}$/)
  })
})

describe('buildFormSections', () => {
  it('starts each new record form with its primary title field', () => {
    const sections = buildFormSections([
      field('selling_price', 'Currency', ''),
      field('product_name', 'Data', ''),
      { ...field('stock', 'Int', ''), label: 'Inventory' },
    ], 'product_name')

    expect(sections[0].fields.map((item) => item.fieldname)).toEqual(['product_name', 'selling_price', 'stock'])
  })
})

describe('resolveNewRecordLabel', () => {
  it('uses the record name instead of repeating a doctype name field', () => {
    expect(resolveNewRecordLabel('Product', 'Product Name')).toBe('Product')
    expect(resolveNewRecordLabel('Supplier', 'Supplier   Name')).toBe('Supplier')
  })

  it('keeps a useful domain noun from the primary title field', () => {
    expect(resolveNewRecordLabel('Expense Entry', 'Bill')).toBe('Bill')
    expect(resolveNewRecordLabel('Invoice', 'Reference')).toBe('Invoice')
    expect(resolveNewRecordLabel('Task')).toBe('Task')
  })

  it('never names a record after a Link or choice title field', () => {
    expect(resolveNewRecordLabel('Sales Order', 'Customer', 'Link')).toBe('Sales Order')
    expect(resolveNewRecordLabel('Ticket', 'Status', 'Select')).toBe('Ticket')
    expect(resolveNewRecordLabel('Expense Entry', 'Bill', 'Data')).toBe('Bill')
  })
})

describe('legacy compatibility field visibility', () => {
  it('hides an empty legacy value on new forms but shows it on existing records', () => {
    const legacyReference = { ...field('reference', 'Data', ''), label: 'Legacy Reference', depends_on: 'reference' }

    expect(isFieldVisible(legacyReference, {})).toBe(false)
    expect(isFieldVisible(legacyReference, { reference: 'OLD-LEAD-17' })).toBe(true)
  })
})

describe('applyTenantCurrencyDefaults', () => {
  const currencyField = { fieldname: 'currency', fieldtype: 'Link', options: 'Currency' } as Field
  const other = { fieldname: 'customer', fieldtype: 'Link', options: 'Customer' } as Field
  it('fills empty currency link fields only', () => {
    expect(applyTenantCurrencyDefaults([currencyField, other], { currency: '' }, 'KES')).toEqual({ currency: 'KES' })
  })
  it('keeps existing values and returns same object when unchanged', () => {
    const data = { currency: 'USD' }
    expect(applyTenantCurrencyDefaults([currencyField], data, 'KES')).toBe(data)
    expect(applyTenantCurrencyDefaults([currencyField], {}, undefined)).toEqual({})
  })
})

describe('requiredFieldError', () => {
  const field: Field = { fieldname: 'qty', label: 'Qty', fieldtype: 'Int', reqd: true } as unknown as Field
  it('flags empty required fields and ignores filled, optional or hidden ones', () => {
    expect(requiredFieldError(field, '', {})).toBe('Qty is required.')
    expect(requiredFieldError(field, 0, {})).toBeNull()
    expect(requiredFieldError({ ...field, reqd: false }, '', {})).toBeNull()
    expect(requiredFieldError({ ...field, hidden: true }, '', {})).toBeNull()
  })
})

describe('date defaults on create', () => {
  const now = new Date(2026, 10, 17, 9, 42, 33, 500)
  it.each([
    { name: 'Date with no default starts today', fieldtype: 'Date' as const, defaultValue: '', expected: '2026-11-17' },
    { name: 'Datetime with no default starts now, rounded to the minute', fieldtype: 'Datetime' as const, defaultValue: '', expected: new Date(2026, 10, 17, 9, 42, 0, 0).toISOString() },
    { name: 'a configured default is left to the field default rules', fieldtype: 'Date' as const, defaultValue: '2025-01-01', expected: undefined },
    { name: 'other field types get no date default', fieldtype: 'Data' as const, defaultValue: '', expected: undefined },
  ])('$name', ({ fieldtype, defaultValue, expected }) => {
    expect(blankDateDefault(field('when', fieldtype, defaultValue), now)).toBe(expected)
  })

  it('blank quick-create rows carry only the date defaults', () => {
    const row = blankDateDefaults([field('when', 'Date', ''), field('title', 'Data', '')], now)
    expect(row).toEqual({ when: '2026-11-17' })
  })

  it('buildDefaultFormData fills an undated Date field with today', () => {
    expect(buildDefaultFormData([field('when', 'Date', '')]).when).toMatch(/^\d{4}-\d{2}-\d{2}$/)
  })
})
