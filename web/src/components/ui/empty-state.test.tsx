import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { EmptyState } from './empty-state'

describe('EmptyState', () => {
  it.each([
    { name: 'framed list gets the dashed frame', framed: true, has: ['border-dashed', 'border-ws-line-control', 'rounded-ws-card', 'py-14'], not: [] },
    { name: 'unframed sits inside a table without the frame', framed: false, has: ['py-10'], not: ['border-dashed'] },
  ])('$name', ({ framed, has, not }) => {
    const html = renderToStaticMarkup(<EmptyState title="No customers match these filters" framed={framed} />)
    for (const token of has) expect(html).toContain(token)
    for (const token of not) expect(html).not.toContain(token)
  })

  it('reads title, then sentence, then the one action', () => {
    const html = renderToStaticMarkup(
      <EmptyState title="No customers match these filters" text="Change or clear a filter." icon={<svg />}>
        <button type="button">Clear filters</button>
      </EmptyState>,
    )
    expect(html.indexOf('No customers match these filters')).toBeLessThan(html.indexOf('Change or clear a filter.'))
    expect(html.indexOf('Change or clear a filter.')).toBeLessThan(html.indexOf('Clear filters'))
  })

  it('hides the icon from assistive tech', () => {
    expect(renderToStaticMarkup(<EmptyState title="Nothing" icon={<svg />} />)).toContain('aria-hidden="true"')
  })
})
