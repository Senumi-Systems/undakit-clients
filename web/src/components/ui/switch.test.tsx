// @vitest-environment jsdom
import { renderToStaticMarkup } from 'react-dom/server'
import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { Switch } from './switch'

describe('Switch', () => {
  it.each([
    { name: 'is a 40 by 24 track', token: 'w-10' },
    { name: 'track is the accent when on and the strong line when off', token: 'bg-ws-accent' },
    { name: 'thumb is a 20px paper circle with the shade-2 shadow', token: 'shadow-[0_1px_2px_var(--ws-shade-2)]' },
    { name: 'thumb slides in 120ms on transform only, not when reduced motion', token: 'motion-reduce:transition-none' },
    { name: 'phone touch target is 44px', token: 'touch:-inset-2.5' },
    { name: 'keyboard focus draws the ink outline with no halo', token: 'peer-focus-visible:outline-ws-ink' },
  ])('$name', ({ token }) => {
    expect(renderToStaticMarkup(<Switch checked readOnly aria-label="Notify" />)).toContain(token)
  })

  it('off track uses the strong line colour', () => {
    expect(renderToStaticMarkup(<Switch readOnly aria-label="Notify" />)).toContain('bg-ws-line-strong')
  })

  it('is a switch role with aria-checked and the setting name', () => {
    const html = renderToStaticMarkup(<Switch checked readOnly aria-label="WhatsApp" />)
    expect(html).toContain('role="switch"')
    expect(html).toContain('aria-checked="true"')
    expect(html).toContain('aria-label="WhatsApp"')
  })

  it('reports the new state and updates when uncontrolled', () => {
    const onCheckedChange = vi.fn()
    render(<Switch aria-label="Quiet hours" onCheckedChange={onCheckedChange} />)
    const sw = screen.getByRole('switch', { name: 'Quiet hours' })
    expect(sw.getAttribute('aria-checked')).toBe('false')
    fireEvent.click(sw)
    expect(onCheckedChange).toHaveBeenLastCalledWith(true)
    expect(sw.getAttribute('aria-checked')).toBe('true')
  })

  it('leaves the state to the caller when controlled', () => {
    const onCheckedChange = vi.fn()
    render(<Switch aria-label="Email" checked={false} onCheckedChange={onCheckedChange} />)
    fireEvent.click(screen.getByRole('switch', { name: 'Email' }))
    expect(onCheckedChange).toHaveBeenLastCalledWith(true)
    expect(screen.getByRole('switch', { name: 'Email' }).getAttribute('aria-checked')).toBe('false')
  })
})
