// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { NO_FILTERS } from '@/lib/list-filters'
import {
  isSavedViewDirty,
  readSavedRecordViews,
  savedViewNameError,
  savedViewsKey,
  writeSavedRecordViews,
  type SavedRecordView,
} from './record-saved-views'

const base: SavedRecordView = {
  id: 'v1',
  name: 'Owe money',
  shared: false,
  view: 'grid',
  filters: NO_FILTERS,
  sort: '',
  columns: { hidden: [], order: [] },
  density: 'comfortable',
}

afterEach(() => {
  window.localStorage.clear()
  vi.restoreAllMocks()
})

describe('savedViewsKey', () => {
  it.each([
    ['/s/airtime', 'Sales', 'undakit.record-views./s/airtime.Sales'],
    ['', 'Sales', 'undakit.record-views.default.Sales'],
  ])('keys site %j and record type %s as %s', (site, doctype, key) => {
    expect(savedViewsKey(site, doctype)).toBe(key)
  })
})

describe('savedViewNameError', () => {
  const views = [base, { ...base, id: 'v2', name: 'Wholesale' }]
  it.each([
    ['', 'Give the view a name.'],
    ['   ', 'Give the view a name.'],
    ['x'.repeat(41), 'Use 40 characters or fewer.'],
    ['wholesale', 'You already have a view called wholesale.'],
    ['Fresh', ''],
  ])('reads name %j as %j', (name, error) => {
    expect(savedViewNameError(name, views)).toBe(error)
  })

  it('accepts 40 characters, and lets a view keep its own name when renamed', () => {
    expect(savedViewNameError('x'.repeat(40), views)).toBe('')
    expect(savedViewNameError('Wholesale', views, 'v2')).toBe('')
  })
})

describe('saved view storage', () => {
  it('round-trips the views under the key', () => {
    const key = savedViewsKey('/s/a', 'Sales')
    expect(writeSavedRecordViews(key, [base])).toBe(true)
    expect(readSavedRecordViews(key)).toEqual([base])
  })

  it('reads a malformed value as no views', () => {
    window.localStorage.setItem('k', '{not json')
    expect(readSavedRecordViews('k')).toEqual([])
    window.localStorage.setItem('k', JSON.stringify([{ id: 'x' }]))
    expect(readSavedRecordViews('k')).toEqual([])
  })

  it('reports a refused write instead of throwing', () => {
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('quota') })
    expect(writeSavedRecordViews('k', [base])).toBe(false)
  })

  it('reads storage that throws as no views', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => { throw new Error('blocked') })
    expect(readSavedRecordViews('k')).toEqual([])
  })
})

describe('isSavedViewDirty', () => {
  const current = { view: base.view, filters: base.filters, sort: '', columns: base.columns, density: base.density }
  it.each([
    ['the same view', {}, false],
    ['another sort', { sort: 'owes DESC' }, true],
    ['another view type', { view: 'cards' as const }, true],
    ['another density', { density: 'compact' as const }, true],
    ['other filters', { filters: { match: 'all' as const, rules: [{ field: 'a', op: 'is', value: 'b' }] } }, true],
    ['other columns', { columns: { hidden: ['phone'], order: [] } }, true],
  ])('is %s: %s', (_label, change, dirty) => {
    expect(isSavedViewDirty(base, { ...current, ...change } as typeof current)).toBe(dirty)
  })
})
