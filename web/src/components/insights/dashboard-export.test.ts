import { describe, expect, it } from 'vitest'
import type { DashboardDefinition } from '@/lib/api/insights'
import { dashboardCsvOf } from './dashboard-export'

const dashboard: DashboardDefinition = {
  name: 'service_requests', label: 'Service requests', default_range: 'last_30_days',
  tiles: [{ metric: 'request_count' }],
  charts: [{ id: 'by_status', title: 'Requests by status', kind: 'bar', metrics: ['request_count'], by: 'status' }],
}

describe('dashboard CSV export', () => {
  it('exports dashboard tiles, chart groups, compare values, and safely quoted labels', () => {
    const text = dashboardCsvOf(dashboard, [{ data: { metrics: ['request_count'], dimensions: [], rows: [{ bucket: 'range', group: [], values: ['12'] }], previous: [{ bucket: 'range', group: [], values: ['9'] }] } }], [{ data: { metrics: ['request_count'], dimensions: ['status'], rows: [{ bucket: 'range', group: ['=HYPERLINK("x")'], labels: ['=HYPERLINK("x")'], values: ['2'] }], previous: [{ bucket: 'range', group: ['Open'], values: ['1'] }] } }], { from: '2026-12-01', to: '2026-12-21' })
    expect(text).toContain('Service requests,Tile,request_count')
    expect(text).toContain('Service requests,Requests by status,request_count,range,"\'=HYPERLINK(""x"")",2,1,2026-12-01,2026-12-21')
    expect(text.split('\r\n')).toHaveLength(3)
  })

  it('keeps an empty export header when no query data is available', () => {
    expect(dashboardCsvOf(dashboard, [], [], { from: '2026-12-21', to: '2026-12-21' })).toBe('Dashboard,Section,Metric,Period,Group,Value,Previous,From,To')
  })
})
