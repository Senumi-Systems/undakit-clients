import { describe, expect, it, vi } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import { ImportRowCheck, type DuplicateRule } from './ImportRowCheck'
import type { Field } from '@/types/undakit'
import type { ImportReport } from '@/lib/api/csv-import'

const report = (over: Partial<ImportReport> = {}): ImportReport => ({
  import_id: 'i',
  total: 4,
  succeeded: 2,
  failed: 2,
  dry_run: true,
  rows: [
    { row: 2, ok: true },
    { row: 3, ok: false, error: { code: 'validation', message: 'Phone is too short', details: { field: 'phone' } } },
    { row: 4, ok: true },
    { row: 5, ok: false, error: { code: 'validation', message: 'Name is missing', details: { field: 'name' } } },
  ],
  ...over,
})
const phone = { fieldname: 'phone', label: 'Phone', fieldtype: 'Data', unique: true } as Field

function render(over: Partial<Parameters<typeof ImportRowCheck>[0]> = {}) {
  const props = { report: report(), mapping: { Phone: 'phone' }, keyField: phone, duplicate: 'update' as DuplicateRule, onDuplicateChange: vi.fn(), onBack: vi.fn(), onImport: vi.fn(), busy: false, ...over }
  return renderToStaticMarkup(<ImportRowCheck {...props} />)
}

describe('ImportRowCheck', () => {
  it('lists problem rows before valid ones, each with its fix', () => {
    const html = render()
    expect(html.indexOf('Phone is too short')).toBeLessThan(html.indexOf('>Ready<'))
    expect(html.indexOf('Name is missing')).toBeLessThan(html.indexOf('>Ready<'))
  })

  it.each([
    [2, 2, 'Import 2 rows, leave out 2'],
    [1, 0, 'Import 1 row'],
    [3, 1, 'Import 3 rows, leave out 1'],
  ])('labels Import for %i valid and %i failed rows', (succeeded, failed, label) => {
    expect(render({ report: report({ succeeded, failed }) })).toContain(label)
  })

  it('says nothing is saved until Import, and the duplicate rule names the key', () => {
    const html = render()
    expect(html).toContain('Nothing is saved until you press Import.')
    expect(html).toContain('When a record with the same Phone already exists')
    expect(html).toContain("Update it with what&#x27;s in the file")
  })

  it('disables update when no unique field is mapped, and says how to enable it', () => {
    const html = render({ keyField: undefined, duplicate: 'add' })
    expect(html).toContain('Map a unique field, such as a phone number, to match duplicates.')
    expect(html).toContain('disabled=""')
  })

  it('cannot import when no row is valid', () => {
    expect(render({ report: report({ succeeded: 0, failed: 2 }) })).toMatch(/<button[^>]*disabled=""[^>]*>Import/)
  })
})
