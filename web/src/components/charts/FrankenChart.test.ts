import { describe, expect, it } from 'vitest'
import { donutChartValues } from './FrankenChart'

describe('Franken donut chart data', () => {
  it('converts the shared series shape to Apex donut values', () => {
    expect(donutChartValues([{ name: 'Value', data: [12, null, 4], type: 'bar' }])).toEqual([12, 0, 4])
  })

  it('returns an empty series when no data is provided', () => {
    expect(donutChartValues([])).toEqual([])
  })
})
