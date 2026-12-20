import type { ReactNode } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'
import { Breadcrumbs } from './Breadcrumbs'

vi.mock('@tanstack/react-router', () => ({
  Link: ({ to, children, ...rest }: { to: string; children?: ReactNode } & Record<string, unknown>) => <a href={to} {...rest}>{children}</a>,
}))

describe('Breadcrumbs on phones', () => {
  it.each([
    ['no trail', [], '/workspace', 'Back to Home'],
    ['a linked and a current crumb', [{ label: 'Sales', to: '/workspace/sales' }, { label: 'SALE-1' }], '/workspace/sales', 'Back to Sales'],
    ['a trail whose last linked crumb is the parent', [{ label: 'Selling' }, { label: 'Sales', to: '/workspace/sales' }, { label: 'New' }], '/workspace/sales', 'Back to Sales'],
  ])('one back link to the parent with %s', (_label, items, href, name) => {
    const markup = renderToStaticMarkup(<Breadcrumbs items={items} />)
    expect(markup).toContain(`href="${href}"`)
    expect(markup).toContain(`aria-label="${name}"`)
  })

  it('draws no breadcrumb landmark, so the top bar trail is the only one', () => {
    const markup = renderToStaticMarkup(<Breadcrumbs items={[{ label: 'Sales', to: '/workspace/sales' }, { label: 'SALE-1' }]} />)
    expect(markup).not.toContain('<nav')
    expect(markup).toContain('@min-[761px]/app:hidden')
  })

  it('the back link is a 44px touch target and its icon is hidden from assistive tech', () => {
    const markup = renderToStaticMarkup(<Breadcrumbs items={[{ label: 'Sales', to: '/workspace/sales' }]} />)
    expect(markup).toContain('min-h-11')
    expect(markup).not.toMatch(/<svg(?![^>]*aria-hidden="true")/)
  })
})
