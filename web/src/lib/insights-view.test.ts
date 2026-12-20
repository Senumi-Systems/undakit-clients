import { describe, expect, it } from 'vitest'
import { pathWithInsightsView, type InsightsView } from './insights-view'

const view: InsightsView = { report: 'shop', range: 'last_3_months', compare: true }

describe('pathWithInsightsView', () => {
  it.each([
    { name: 'a report route carries its range and Compare', path: '/workspace/insights/shop', v: view, want: '/workspace/insights/shop?range=last_3_months&compare=on' },
    { name: 'a tenant-prefixed report route carries it too', path: '/s/site-1/workspace/insights/shop', v: view, want: '/s/site-1/workspace/insights/shop?range=last_3_months&compare=on' },
    { name: 'Compare off reads off', path: '/workspace/insights/shop', v: { ...view, compare: false }, want: '/workspace/insights/shop?range=last_3_months&compare=off' },
    { name: 'another report is not described with this view', path: '/workspace/insights/stock', v: view, want: '/workspace/insights/stock' },
    { name: 'a page that is not a report is unchanged', path: '/workspace/sale', v: view, want: '/workspace/sale' },
    { name: 'no view recorded leaves the path alone', path: '/workspace/insights/shop', v: null, want: '/workspace/insights/shop' },
  ])('$name', ({ path, v, want }) => {
    expect(pathWithInsightsView(path, v)).toBe(want)
  })
})
