import { describe, expect, it, vi, beforeEach } from 'vitest'

const { postForm } = vi.hoisted(() => ({ postForm: vi.fn() }))
vi.mock('./client', async (orig) => ({ ...(await orig<typeof import('./client')>()), api: { postForm } }))

import type { DocType } from '@/types/undakit'
import { UndakitApiError } from './client'
import { describeImportError, describeRowError, duplicateKeyField, importFieldHint, importFileProblem, missingRequiredFields, parseCsvHeader, previewCsvImport, runCsvImport, splitImportTargets, suggestMapping } from './csv-import'

describe('csv import api', () => {
  beforeEach(() => vi.clearAllMocks())

  it('parses BOM, semicolons and quoted headers', () => {
    expect(parseCsvHeader(String.fromCharCode(0xfeff) + 'sku;"Unit, price";qty\nA;1;2')).toEqual(['sku', 'Unit, price', 'qty'])
    expect(parseCsvHeader('a,b\r\n1,2')).toEqual(['a', 'b'])
  })

  it('suggests mapping by fieldname or label', () => {
    expect(suggestMapping(['SKU', 'Unit Price', 'x'], [{ fieldname: 'sku' }, { fieldname: 'price', label: 'Unit price' }])).toEqual({ SKU: 'sku', 'Unit Price': 'price' })
  })

  it('posts a dry-run multipart spec', async () => {
    postForm.mockResolvedValue({ total: 1 })
    const file = new File(['a\n1'], 'a.csv')
    await previewCsvImport('Thing', file, { a: 'f' }, 'imp-1')
    const [path, form] = postForm.mock.calls[0]
    expect(path).toBe('/api/v1/import')
    expect(JSON.parse(form.get('spec'))).toEqual({ import_id: 'imp-1', target: { doctype: 'Thing' }, mapping: { a: 'f' }, dry_run: true })
    expect(form.get('file')).toBeInstanceOf(File)
  })
})

describe('import targets and error copy', () => {
  const dt = (over: Partial<DocType>) => ({ name: 'X', module: 'm', is_submittable: false, is_child_table: false, is_single: false, track_changes: false, title_field: 'name', search_fields: '', sort_field: '', sort_order: '', description: '', fields: [], ...over }) as DocType

  it('offers crud and unset ownership, explains commands_only, never offers child tables', () => {
    const { importable, operationOnly } = splitImportTargets([
      dt({ name: 'Plain' }),
      dt({ name: 'Owned', module_owner_id: 'm1', module_ownership_mode: 'crud' }),
      dt({ name: 'OwnedDefault', module_owner_id: 'm1' }),
      dt({ name: 'Ops', module_owner_id: 'm1', module_ownership_mode: 'commands_only' }),
      dt({ name: 'Row', is_child_table: true }),
    ])
    expect(importable.map((d) => d.name)).toEqual(['Plain', 'Owned', 'OwnedDefault'])
    expect(operationOnly.map((d) => d.name)).toEqual(['Ops'])
  })

  it('words unresolved and ambiguous links with the column and value', () => {
    const row = (message: string) => ({ row: 3, ok: false, error: { message, details: { field: 'category' } } })
    expect(describeRowError(row('import.link_unresolved: no Group named "Grocery" (create it first or fix the value)'), { Category: 'category' }))
      .toBe('Category "Grocery" was not found. Import Group records first.')
    expect(describeRowError({ row: 3, ok: false, error: { code: 'import.link_ambiguous', message: '2 Group records are titled "Grocery"; use the record name', details: { field: 'category' } } }, { Category: 'category' }))
      .toBe('Several records are titled "Grocery" (Category). Use the record name.')
    expect(describeRowError({ row: 1, ok: false, error: { message: 'bad number' } })).toBe('bad number')
  })

  it('words 403 and owned-target failures plainly', () => {
    expect(describeImportError(new UndakitApiError('cannot import on Thing', 'permission.denied', 403), 'Thing')).toBe('You need permission to create and import Thing records.')
    expect(describeImportError(new UndakitApiError('module-owned', 'import.target_owned', 400), 'Thing')).toBe('Thing records are changed through operations, not record imports.')
    expect(describeImportError(new UndakitApiError('file is required', 'import.mapping_invalid', 400), 'Thing')).toBe('file is required')
  })
})

describe('import file and field hints', () => {
  const field = (fieldname: string, fieldtype = 'Data') => ({ fieldname, label: fieldname.toUpperCase(), fieldtype }) as DocType['fields'][number]

  it.each([
    ['sales.csv', 100, null],
    ['SALES.CSV', 100, null],
    ['sheet.xlsx', 100, 'Choose a CSV file. Excel (.xlsx) files are not read yet; save the sheet as CSV first.'],
    ['big.csv', 5 * 1024 * 1024 + 1, 'This file is larger than 5 MB.'],
    ['edge.csv', 5 * 1024 * 1024, null],
  ])('checks %s (%i bytes)', (name, size, expected) => {
    expect(importFileProblem({ name, size })).toBe(expected)
  })

  it('names the first mappable fields, skipping layout fields', () => {
    const dt = { fields: [field('name'), field('sec', 'Section Break'), field('phone'), field('group'), field('limit'), field('note')] } as DocType
    expect(importFieldHint(dt)).toBe('NAME, PHONE, GROUP, LIMIT')
    expect(importFieldHint({ fields: [] } as unknown as DocType)).toBe('')
  })
})

describe('import run and mapping checks', () => {
  beforeEach(() => vi.clearAllMocks())
  const field = (fieldname: string, over: Record<string, unknown> = {}) => ({ fieldname, label: fieldname, fieldtype: 'Data', reqd: false, unique: false, ...over }) as DocType['fields'][number]
  const fields = [field('name', { reqd: true }), field('phone', { unique: true }), field('group'), field('sec', { fieldtype: 'Section Break', reqd: true })]

  it('sends key_fields only for an update run', async () => {
    postForm.mockResolvedValue({ total: 1 })
    const file = new File(['phone\n1'], 'a.csv')
    await runCsvImport({ doctype: 'Customer', file, mapping: { phone: 'phone' }, importId: 'i', dryRun: true, keyFields: ['phone'] })
    expect(JSON.parse(postForm.mock.calls[0][1].get('spec')).target).toEqual({ doctype: 'Customer', key_fields: ['phone'] })
    await runCsvImport({ doctype: 'Customer', file, mapping: { phone: 'phone' }, importId: 'i', dryRun: false, keyFields: [] })
    expect(JSON.parse(postForm.mock.calls[1][1].get('spec')).target).toEqual({ doctype: 'Customer' })
  })

  it('reports required fields with no column, layout fields excluded', () => {
    expect(missingRequiredFields(fields, { a: 'phone' }).map((f) => f.fieldname)).toEqual(['name'])
    expect(missingRequiredFields(fields, { a: 'name' })).toEqual([])
  })

  it('picks the first mapped unique field as the duplicate key', () => {
    expect(duplicateKeyField(fields, { a: 'name' })).toBeUndefined()
    expect(duplicateKeyField(fields, { a: 'phone' })?.fieldname).toBe('phone')
  })
})
