import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { Meter } from './meter'

describe('Meter', () => {
  it.each([
    { name: 'normal fill in action colour', props: { used: 500, limit: 1000 }, has: ['bg-ws-action', 'scaleX(0.5)', '500 of 1,000 records'], not: ['Over by'] },
    { name: 'near 80 % is amber', props: { used: 850, limit: 1000 }, has: ['bg-ws-amber-ink'], not: ['bg-ws-red'] },
    { name: 'over is red with the amount over', props: { used: 1100, limit: 1000 }, has: ['bg-ws-red', 'Over by 100 records', '1,100 of 1,000 records'], not: [] },
  ])('$name', ({ props, has, not }) => {
    const html = renderToStaticMarkup(<Meter label="Records" unit="records" {...props} />)
    for (const token of has) expect(html).toContain(token)
    for (const token of not) expect(html).not.toContain(token)
  })

  it('exposes the full value sentence to assistive tech', () => {
    const html = renderToStaticMarkup(<Meter label="Records" used={1100} limit={1000} unit="records" />)
    expect(html).toContain('role="progressbar"')
    expect(html).toContain('aria-valuetext="1,100 of 1,000 records"')
  })

  it('not measured is a dashed box with no bar', () => {
    const html = renderToStaticMarkup(<Meter label="Storage" used={null} limit={5} unit="GB" footnote="Not measured yet" />)
    expect(html).toContain('border-dashed')
    expect(html).toContain('border-ws-line-strong')
    expect(html).not.toContain('role="progressbar"')
  })

  it('no limit shows the value only, with no bar', () => {
    const html = renderToStaticMarkup(<Meter label="Workspaces" used={3} limit={null} unit="workspaces" />)
    expect(html).toContain('3 workspaces')
    expect(html).not.toContain('role="progressbar"')
  })

  it('stale measurement shows its footnote in amber', () => {
    const html = renderToStaticMarkup(<Meter label="Records" used={5} limit={10} unit="records" footnote="Last measured 2 days ago" stale />)
    expect(html).toContain('text-ws-amber-ink')
    expect(html).toContain('Last measured 2 days ago')
  })
})
