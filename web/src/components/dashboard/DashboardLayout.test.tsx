import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { ChartRow, MetricRow } from './DashboardLayout'
import { dashboardRowFor, groupDashboardChildren, type DashboardRow } from './dashboard-rows'

describe('MetricRow phone scroller', () => {
  it('is one keyboard-focusable sideways scroller with a hidden bar and snapping tiles', () => {
    const markup = renderToStaticMarkup(<MetricRow label="Sales"><span>a</span><span>b</span></MetricRow>)
    expect(markup).toMatch(/^<div role="region" aria-label="Sales" tabindex="0" class="[^"]*\bws-scroll-row\b[^"]*"/)
    expect(markup).toMatch(/class="[^"]*\bflex\b[^"]*\bsnap-x\b[^"]*\bsnap-mandatory\b[^"]*\boverflow-x-auto\b/)
    expect(markup).toMatch(/class="[^"]*\bsm:grid\b/)
  })

  it('gives every tile a 70% basis and a snap point', () => {
    const markup = renderToStaticMarkup(<MetricRow><span>a</span><span>b</span></MetricRow>)
    expect(markup.match(/class="min-w-0 flex-\[0_0_70%\] snap-start"/g)).toHaveLength(2)
  })
})

describe('MetricRow columns', () => {
  it.each([
    [1, 'sm:grid-cols-1'],
    [2, 'sm:grid-cols-2'],
    [3, 'sm:grid-cols-2 lg:grid-cols-3'],
    [4, 'sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4'],
    [6, 'sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4'],
  ])('uses the column set for %i tiles', (count, columns) => {
    const tiles = Array.from({ length: count }, (_, i) => <span key={i}>{i}</span>)
    const markup = renderToStaticMarkup(<MetricRow>{tiles}</MetricRow>)
    expect(markup).toContain(`${columns}"`)
  })
})

describe('ChartRow', () => {
  it('splits 1.4fr and 1fr from lg and stacks below', () => {
    const markup = renderToStaticMarkup(<ChartRow><div>chart</div><div>insights</div></ChartRow>)
    expect(markup).toMatch(/^<div class="grid gap-2 lg:grid-cols-\[1\.4fr_1fr\]/)
    expect(markup).not.toMatch(/sm:grid-cols|md:grid-cols/)
  })
})

describe('dashboard child split', () => {
  it.each<[string | undefined, DashboardRow]>([
    ['metric_card', 'metrics'],
    ['comparison_metric', 'metrics'],
    ['chart', 'charts'],
    ['insights_panel', 'charts'],
    ['record_table', 'other'],
    ['dashboard_grid', 'other'],
    [undefined, 'other'],
  ])('puts %s in the %s row', (type, row) => {
    expect(dashboardRowFor(type)).toBe(row)
  })

  it('groups mixed children by their configured types in order', () => {
    const children = [
      createElement('i', { key: 'a' }, 'metric'),
      createElement('i', { key: 'b' }, 'chart'),
      createElement('i', { key: 'c' }, 'table'),
      createElement('i', { key: 'd' }, 'metric'),
    ]
    const groups = groupDashboardChildren(children, [{ type: 'metric_card' }, { type: 'chart' }, { type: 'record_table' }, { type: 'comparison_metric' }])
    expect(groups.metrics).toHaveLength(2)
    expect(groups.charts).toHaveLength(1)
    expect(groups.other).toHaveLength(1)
  })
})
