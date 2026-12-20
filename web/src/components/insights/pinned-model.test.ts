import { describe, expect, it } from 'vitest'
import { defaultDateRange } from './insights-model'
import type { ExploreRecordType, SavedQuestion } from '@/lib/api/explore'
import { pinnedQuestion, pinnedRequest } from './pinned-model'

// A record type with one count and one sum, as the Engine's catalog describes it. Sample words only.
const record: ExploreRecordType = {
  record_type: 'Widget',
  label: 'Widgets',
  time_field: 'date',
  measures: [
    { key: 'count', agg: 'count', label: 'Widgets', format: 'number' },
    { key: 'value', agg: 'sum', field: 'amount', label: 'Value', format: 'currency' },
  ],
  dimensions: [{ path: 'colour', label: 'Colour', kind: 'select', hops: 0 }],
}

const TODAY = '2026-11-21'

describe('pinnedRequest', () => {
  it.each<[string, SavedQuestion, Partial<ReturnType<typeof pinnedRequest>>]>([
    ['reruns the stored measure as one total with the change', { record_type: 'Widget', measure: 'value' }, {
      measures: [{ record_type: 'Widget', agg: 'sum', field: 'amount' }],
      grain: 'range',
      compare: 'previous_period',
    }],
    ['drops the split and the top count: a tile shows one number', { record_type: 'Widget', measure: 'count', by: ['colour'], top: 5, grain: 'day' }, {
      measures: [{ record_type: 'Widget', agg: 'count', field: undefined }],
      grain: 'range',
    }],
    ['keeps the stored filters', { record_type: 'Widget', measure: 'count', filters: [{ field: 'colour', op: '=', value: 'red' }] }, {
      filters: [{ field: 'colour', op: '=', value: 'red' }],
    }],
  ])('%s', (_name, pin, expected) => {
    const request = pinnedRequest(pinnedQuestion(pin, record, TODAY), record)
    expect(request).toMatchObject(expected)
    expect(request.dimensions).toBeUndefined()
    expect(request.top).toBeUndefined()
  })

  it.each([
    ['a preset keeps its own period, counted from today', { record_type: 'Widget', measure: 'count', period: 'last_7_days' }, defaultDateRange('last_7_days', TODAY)],
    ['a custom period keeps its own dates', { record_type: 'Widget', measure: 'count', period: 'custom', from: '2026-10-01', to: '2026-10-31' }, { from: '2026-10-01', to: '2026-10-31' }],
  ])('%s', (_name, pin, expected) => {
    const request = pinnedRequest(pinnedQuestion(pin, record, TODAY), record)
    expect([request.from, request.to]).toEqual([expected.from, expected.to])
  })

  it('moves with today, not with any dashboard range', () => {
    const pin: SavedQuestion = { record_type: 'Widget', measure: 'count', period: 'last_7_days' }
    const later = pinnedRequest(pinnedQuestion(pin, record, '2026-12-05'), record)
    expect([later.from, later.to]).toEqual([defaultDateRange('last_7_days', '2026-12-05').from, defaultDateRange('last_7_days', '2026-12-05').to])
  })
})
