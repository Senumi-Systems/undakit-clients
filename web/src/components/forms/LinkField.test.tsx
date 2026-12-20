// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest'
import { cleanup, render } from '@testing-library/react'
import { renderToStaticMarkup } from 'react-dom/server'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { LinkField } from './LinkField'
import { makeField } from '@/lib/published-form'

describe('LinkField accessibility', () => {
  it('renders a labelled combobox wired to its listbox', () => {
    const markup = renderToStaticMarkup(
      <QueryClientProvider client={new QueryClient()}>
        <LinkField field={makeField('customer', 'Link', { label: 'Customer', options: 'Customer' })} value="" onChange={() => undefined} disabled={false} catalog={null} />
      </QueryClientProvider>,
    )
    expect(markup).toContain('for="field-customer"')
    expect(markup).toMatch(/<input[^>]*id="field-customer"[^>]*role="combobox"/)
    expect(markup).toContain('aria-expanded="false"')
    expect(markup).toMatch(/aria-controls="[^"]+"/)
    expect(markup).toContain('aria-autocomplete="list"')
  })
})

describe('LinkField in a table cell', () => {
  afterEach(() => cleanup())

  it.each([
    ['a table cell or quick-create row', true, 'h-[calc(var(--ws-row-h)-8px)]', 'h-9'],
    ['a form', false, 'h-9', 'h-[calc(var(--ws-row-h)-8px)]'],
  ])('sizes the box for %s', (_where, compact, expected, unexpected) => {
    const { container, unmount } = render(
      <QueryClientProvider client={new QueryClient()}>
        <LinkField field={makeField('customer', 'Link', { label: 'Customer', options: 'Customer' })} value="" onChange={() => undefined} disabled={false} catalog={null} compact={compact} hideLabel={compact} />
      </QueryClientProvider>,
    )
    const box = container.querySelector('input[role="combobox"]')
    expect(box?.className.split(' ')).toContain(expected)
    expect(box?.className.split(' ')).not.toContain(unexpected)
    expect(box?.className).not.toContain('touch:h-12')
    unmount()
  })
})
