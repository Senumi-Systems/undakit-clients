import type { ReactNode } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'
import { MetricTile, type MetricTone } from './MetricTile'

vi.mock('@tanstack/react-router', () => ({
  // Mirrors the router: path params are encoded into the template.
  Link: ({ to, params, children, ...rest }: { to: string; params?: Record<string, string>; children?: ReactNode } & Record<string, unknown>) => (
    <a href={to.replace(/\$(\w+)/g, (_, key: string) => encodeURIComponent(params?.[key] ?? ''))} {...rest}>{children}</a>
  ),
}))

describe('MetricTile note tone', () => {
  it.each<[MetricTone, string]>([
    ['up', 'text-ws-success-ink'],
    ['down', 'text-ws-red-ink'],
    ['warn', 'text-ws-amber-ink'],
    ['neutral', 'text-ws-ink-3'],
  ])('colours the note for %s', (tone, className) => {
    const markup = renderToStaticMarkup(<MetricTile label="Sales" value="KES 1" note="Note" tone={tone} />)
    expect(markup).toMatch(new RegExp(`class="[^"]*${className}[^"]*">`))
  })

  it.each<[MetricTone | undefined, boolean]>([
    ['up', true],
    ['down', true],
    ['warn', false],
    ['neutral', false],
    [undefined, false],
  ])('shows a trend arrow for %s: %s', (tone, arrow) => {
    const markup = renderToStaticMarkup(<MetricTile label="Sales" value="1" note="Note" tone={tone} />)
    expect(markup.includes('<svg')).toBe(arrow)
    if (arrow) expect(markup).toContain('aria-hidden="true"')
  })

  it('omits the note line when no note is given', () => {
    const markup = renderToStaticMarkup(<MetricTile label="Sales" value="1" tone="up" />)
    expect(markup).not.toContain('<svg')
    expect(markup).not.toContain('text-ws-success-ink')
  })
})

describe('MetricTile links and loading', () => {
  it.each([
    ['sale', '/workspace/sale'],
    ['Work Order', '/workspace/Work%20Order'],
  ])('links the whole tile to the record type %s with the name encoded', (doctype, href) => {
    const markup = renderToStaticMarkup(<MetricTile label="Unpaid" value="3" doctype={doctype} />)
    expect(markup).toMatch(new RegExp(`<a href="${href}"[^>]*class="[^"]*focus-visible:ring-2`))
  })

  it('renders a plain container without href', () => {
    const markup = renderToStaticMarkup(<MetricTile label="Unpaid" value="3" />)
    expect(markup).not.toContain('<a ')
    expect(markup).toMatch(/^<div class="[^"]*rounded-ws-card/)
  })

  it.each([
    ['linked', { doctype: 'sale' }],
    ['plain', {}],
  ])('renders a skeleton instead of the value when loading (%s)', (_kind, extra) => {
    const markup = renderToStaticMarkup(<MetricTile label="Unpaid" value="3" loading {...extra} />)
    expect(markup).toMatch(/<span[^>]*data-skel[^>]*aria-busy="true"[^>]*aria-label="Loading Unpaid"/)
    expect(markup).not.toContain('>3<')
  })
})
