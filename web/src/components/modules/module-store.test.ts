import { describe, expect, it } from 'vitest'
import type { MarketplacePackage } from '@/lib/api/marketplace'
import { ALL_MODULES, filterModules, installedItems, moduleCategories, readableRequirement } from './module-store'

function module(overrides: Partial<MarketplacePackage> & { id: string; name: string }): MarketplacePackage {
  return {
    publisher: 'Test', version: '1.0.0', type: 'template', category: undefined, summary: undefined,
    compatibility: [], manifest_permissions: [], permissions: [], capabilities: [], required_services: [], cleanup: [],
    security_status: 'reviewed', license: '', review_status: 'published', state: 'published', created_at: '', updated_at: '',
    ...overrides,
  }
}

const catalog = [
  module({ id: 'a', name: 'Alpha', category: 'Money', summary: 'Ledger for expenses' }),
  module({ id: 'b', name: 'Bravo', category: 'Stock', components: [{ release_id: 'r', name: 'Shelves', selection: 'required', includes: ['Bin location'] }] }),
  module({ id: 'c', name: 'Charlie', category: '  ' }),
  module({ id: 'd', name: 'Delta', category: 'Money', outcomes: ['Reconcile the cash book'] }),
]

describe('moduleCategories', () => {
  it.each([
    ['no modules', [], []],
    ['blank categories are skipped and duplicates merged', catalog, ['Money', 'Stock']],
  ])('%s', (_name, input, want) => {
    expect(moduleCategories(input)).toEqual(want)
  })
})

describe('filterModules', () => {
  it.each([
    ['empty query keeps everything', { query: '', category: ALL_MODULES }, ['a', 'b', 'c', 'd']],
    ['whitespace query keeps everything', { query: '   ', category: ALL_MODULES }, ['a', 'b', 'c', 'd']],
    ['category narrows the list', { query: '', category: 'Money' }, ['a', 'd']],
    ['search reads name and summary', { query: 'ledger', category: ALL_MODULES }, ['a']],
    ['search reads component includes', { query: 'bin', category: ALL_MODULES }, ['b']],
    ['search reads outcomes', { query: 'cash book', category: ALL_MODULES }, ['d']],
    ['every word must match', { query: 'cash ledger', category: ALL_MODULES }, []],
    ['category and search combine', { query: 'cash', category: 'Stock' }, []],
    ['case is ignored', { query: 'ALPHA', category: ALL_MODULES }, ['a']],
  ])('%s', (_name, filter, want) => {
    expect(filterModules(catalog, filter).map((item) => item.id)).toEqual(want)
  })
})

describe('readableRequirement', () => {
  it.each([
    ['stock sentence is rewritten', 'Add your organization’s initial records before using this setup in daily operations.', 'Add your existing records before using this for day-to-day work.'],
    ['other text is kept, trimmed', '  Needs a till printer  ', 'Needs a till printer'],
  ])('%s', (_name, input, want) => {
    expect(readableRequirement(input)).toBe(want)
  })
})

describe('installedItems', () => {
  it.each([
    ['names every component', [{ release_id: 'r1', name: 'Shelves', selection: 'required' as const }, { release_id: 'r2', name: ' Bins ', selection: 'optional' as const }], ['Shelves', 'Bins']],
    ['falls back to the module name', [], ['Alpha']],
  ])('%s', (_name, components, want) => {
    expect(installedItems(module({ id: 'x', name: 'Alpha', components }))).toEqual(want)
  })
})
