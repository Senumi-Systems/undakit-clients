import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import ChartView from './ChartView'
import type { ViewComponentProps } from './registry'

type States = Pick<ViewComponentProps, 'data' | 'isLoading'>

const render = (props: States) => {
  const view = { config: { label: 'Sales by day', bindings: { chart_type: 'bar' } }, ...props } as unknown as ViewComponentProps
  return renderToStaticMarkup(<ChartView {...view} />)
}

describe('ChartView states', () => {
  it.each([
    ['no rows', { data: { data: [] } }],
    ['no data object', {}],
  ])('shows the dashed empty state for %s', (_, props) => {
    const markup = render(props)
    expect(markup).toContain('border-dashed border-ws-line-control')
    expect(markup).toContain('No data yet')
    expect(markup).toContain('The chart fills in when there are records.')
    expect(markup).not.toContain('<svg')
  })

  it('shows a skeleton while loading, even with rows', () => {
    const markup = render({ isLoading: true, data: { data: [{ name: 'Mon', value: 1 }] } })
    expect(markup).toMatch(/^<span[^>]*data-skel[^>]*aria-busy="true"/)
    expect(markup).not.toContain('No data yet')
  })
})

describe('ChartView card', () => {
  it('frames a bar chart with the designed card and label header', () => {
    const markup = render({ data: { data: [{ name: 'Mon', value: 3 }, { name: 'Tue', value: 9 }] } })
    expect(markup).toMatch(/^<div class="p-3\.5 rounded-ws-card bg-ws-paper border border-ws-line">/)
    expect(markup).toContain('<strong>Sales by day</strong>')
    expect(markup).toContain('aria-label="Sales by day, highest Tue at 9"')
  })
})
