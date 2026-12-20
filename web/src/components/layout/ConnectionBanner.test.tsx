// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { renderToStaticMarkup } from 'react-dom/server'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { ConnectionBannerView } from './ConnectionBanner'

afterEach(cleanup)

describe('ConnectionBannerView', () => {
  it.each([
    { name: 'renders nothing while online', status: 'online' as const, contains: [], absent: ['role="status"'] },
    { name: 'says only what is true while offline', status: 'offline' as const, contains: ['role="status"', 'You’re offline.', 'Changes can’t be saved until you’re back.', 'Try now'], absent: ['waiting', 'sent', 'kept', 'Last synced'] },
    { name: 'confirms back online in a status region', status: 'back' as const, contains: ['role="status"', 'You’re back online.'], absent: ['You’re offline.', 'Try now'] },
  ])('$name', ({ status, contains, absent }) => {
    const html = renderToStaticMarkup(<ConnectionBannerView status={status} />)
    if (contains.length === 0) expect(html).toBe('')
    for (const text of contains) expect(html).toContain(text)
    for (const text of absent) expect(html).not.toContain(text)
  })

  it('runs the re-check from Try now and shows it busy while it runs', () => {
    const onTryNow = vi.fn()
    const { rerender } = render(<ConnectionBannerView status="offline" onTryNow={onTryNow} />)
    fireEvent.click(screen.getByRole('button', { name: 'Try now' }))
    expect(onTryNow).toHaveBeenCalledTimes(1)
    rerender(<ConnectionBannerView status="offline" checking onTryNow={onTryNow} />)
    const busy = screen.getByRole('button', { name: 'Trying…' })
    expect(busy.hasAttribute('disabled')).toBe(true)
    expect(busy.getAttribute('aria-busy')).toBe('true')
  })
})
