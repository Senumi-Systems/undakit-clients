// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { AiDraftLabel, type AiSource } from './AiDraftLabel'

afterEach(cleanup)

const sources: AiSource[] = [
  { label: 'Customers: Owes > KES 1,000', href: '/customers?owes=1000' },
  { label: 'Sales: unpaid' },
]

describe('AiDraftLabel', () => {
  it.each([
    { name: 'a draft shows the pill', props: {}, pill: true, line: false },
    { name: 'a draft with sources shows both', props: { sources }, pill: true, line: true },
    { name: 'reviewed drops the pill', props: { reviewed: true }, pill: false, line: false },
    { name: 'reviewed keeps the sources line', props: { reviewed: true, sources }, pill: false, line: true },
  ])('$name', ({ props, pill, line }) => {
    const { container } = render(<AiDraftLabel {...props} />)
    expect(screen.queryByText('AI draft') !== null).toBe(pill)
    expect(screen.queryByText('Used') !== null).toBe(line)
    if (!pill && !line) expect(container.innerHTML).toBe('')
  })

  it('the pill uses the info tint and ink, no dot', () => {
    render(<AiDraftLabel />)
    const pill = screen.getByText('AI draft')
    expect(pill.className).toContain('bg-ws-info-tint')
    expect(pill.className).toContain('text-ws-info-ink')
    expect(pill.querySelector('span[aria-hidden="true"]')).toBeNull()
  })

  it('sources with a href are links, without one plain text', () => {
    render(<AiDraftLabel sources={sources} />)
    const link = screen.getByRole('link', { name: 'Customers: Owes > KES 1,000' })
    expect(link.getAttribute('href')).toBe('/customers?owes=1000')
    expect(screen.getByText('Sales: unpaid').tagName).toBe('SPAN')
    expect(screen.queryAllByRole('link')).toHaveLength(1)
  })

  it('the label is not focusable', () => {
    const { container } = render(<AiDraftLabel sources={sources} />)
    expect(container.querySelector('[tabindex]')).toBeNull()
  })
})
