import { beforeEach, describe, expect, it, vi } from 'vitest'

const { fetchList } = vi.hoisted(() => ({ fetchList: vi.fn() }))
vi.mock('@/lib/api/resources', () => ({ fetchList }))

import type { DocType, Field } from '@/types/undakit'
import { excludedChildTables, exportDateFilters, fetchAllRecords, recordsToCsv } from './export-records'
import type { ServerFilter } from './list-filters'

const field = (fieldname: string, over: Partial<Field> = {}) => ({ fieldname, label: fieldname.toUpperCase(), fieldtype: 'Data', ...over }) as Field

describe('export date filters', () => {
  it.each([
    ['', '', []],
    ['2026-01-01', '', [['creation', '>=', '2026-01-01']]],
    ['', '2026-01-31', [['creation', '<', '2026-02-01']]],
    ['2026-02-28', '2026-03-01', [['creation', '>=', '2026-02-28'], ['creation', '<', '2026-03-02']]],
    ['', '2026-12-31', [['creation', '<', '2027-01-01']]],
  ])('from %j to %j', (from, to, expected) => {
    expect(exportDateFilters(from, to)).toEqual(expected)
  })
})

describe('recordsToCsv', () => {
  it('writes labels, skips layout and child-table fields, and quotes cells', () => {
    const fields = [field('name', { label: 'Name' }), field('sec', { fieldtype: 'Section Break' }), field('lines', { fieldtype: 'Table' }), field('note', { label: '' })]
    const csv = recordsToCsv(fields, [{ name: 'A "quoted", row', note: 'x' }, { name: null, lines: [], note: 'y' }])
    expect(csv).toBe('"Name","note"\r\n"A ""quoted"", row","x"\r\n"","y"')
  })

  it('writes just the header when there are no records', () => {
    expect(recordsToCsv([field('name', { label: 'Name' })], [])).toBe('"Name"')
  })
})

describe('fetchAllRecords', () => {
  beforeEach(() => fetchList.mockReset())

  const page = (count: number, total: number) => ({ data: Array.from({ length: count }, (_, i) => ({ n: i })), meta: { doctype: 'Thing', total } })
  const filters: ServerFilter[] = [['creation', '>=', '2026-01-01']]

  it.each([
    { name: 'no records', pages: [[0, 0]], rows: 0, calls: 1 },
    { name: 'fewer than one page', pages: [[3, 3]], rows: 3, calls: 1 },
    { name: 'three pages', pages: [[500, 1200], [500, 1200], [200, 1200]], rows: 1200, calls: 3 },
  ])('reads every page for $name', async ({ pages, rows, calls }) => {
    for (const [count, total] of pages) fetchList.mockResolvedValueOnce(page(count, total))
    expect(await fetchAllRecords('Thing', filters)).toHaveLength(rows)
    expect(fetchList).toHaveBeenCalledTimes(calls)
    expect(fetchList).toHaveBeenNthCalledWith(1, 'Thing', { limit: 500, offset: 0, filters: JSON.stringify(filters), order_by: 'creation asc' })
  })
})

describe('excludedChildTables', () => {
  const doc = (...fields: Field[]) => ({ name: 'Sample', fields }) as DocType

  it.each([
    ['no child-table fields', [doc(field('name'))], []],
    ['labels the child table field', [doc(field('name'), field('lines', { fieldtype: 'Table', label: 'Line items' }))], ['Line items']],
    ['falls back to the fieldname when unlabelled', [doc(field('extras', { fieldtype: 'Table', label: '' }))], ['extras']],
    ['collects across chosen tables', [doc(field('a', { fieldtype: 'Table', label: 'Line items' })), doc(field('b', { fieldtype: 'Table', label: 'Payments' }))], ['Line items', 'Payments']],
    ['ignores no tables chosen', [], []],
  ])('%s', (_, doctypes, expected) => {
    expect(excludedChildTables(doctypes)).toEqual(expected)
  })
})
