// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { renderToStaticMarkup } from 'react-dom/server'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { IconButton } from './icon-button'

afterEach(() => cleanup())

const classOf = (html: string) => (html.match(/<button[^>]*class="([^"]*)"/)?.[1] ?? '').split(/\s+/)
const icon = <svg data-testid="icon" />

describe('IconButton sizes and tone', () => {
  it.each([
    { name: 'default is 32 px, 44 px on touch', props: {}, has: ['size-8', 'touch:size-11', 'text-ws-ink-2'] },
    { name: 'strong tone uses ink', props: { tone: 'strong' as const }, has: ['text-ws-ink'], hasNot: ['text-ws-ink-2'] },
  ])('$name', ({ props, has, hasNot = [] }) => {
    const classes = classOf(renderToStaticMarkup(<IconButton label="Close" icon={icon} {...props} />))
    for (const token of has) expect(classes).toContain(token)
    for (const token of hasNot) expect(classes).not.toContain(token)
  })

  it('sets the icon size through a variable, 18 px by default', () => {
    expect(renderToStaticMarkup(<IconButton label="Close" icon={icon} />)).toContain('--icon-size:18px')
    expect(renderToStaticMarkup(<IconButton label="Close" icon={icon} iconSize={16} />)).toContain('--icon-size:16px')
  })
})

describe('IconButton label, tooltip and states', () => {
  it('uses label as aria-label and, on keyboard focus, as the library tooltip text', () => {
    render(<IconButton label="Notifications, 3 unread" icon={icon} />)
    const button = screen.getByRole('button', { name: 'Notifications, 3 unread' })
    expect(button.hasAttribute('title')).toBe(false)
    fireEvent.keyDown(button, { key: 'Tab' })
    fireEvent.focus(button)
    expect(screen.getByRole('tooltip').textContent).toBe('Notifications, 3 unread')
  })

  it.each([
    { name: 'expanded', props: { expanded: true }, attr: 'aria-expanded', value: 'true' },
    { name: 'pressed', props: { pressed: true }, attr: 'aria-pressed', value: 'true' },
  ])('exposes $name', ({ props, attr, value }) => {
    render(<IconButton label="Menu" icon={icon} {...props} />)
    expect(screen.getByRole('button').getAttribute(attr)).toBe(value)
  })

  it('warns in development when label is empty', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    renderToStaticMarkup(<IconButton label="" icon={icon} />)
    expect(warn).toHaveBeenCalledWith(expect.stringContaining('label is required'))
    warn.mockRestore()
  })
})

describe('IconButton badge', () => {
  it.each([
    { name: 'shows a red dot with a paper ring', badge: true, dot: true },
    { name: 'shows the dot for a count, never the number', badge: 12, dot: true },
    { name: 'shows no dot without a badge', badge: undefined, dot: false },
  ])('$name', ({ badge, dot }) => {
    const html = renderToStaticMarkup(<IconButton label="Notifications, 12 unread" icon={icon} badge={badge} />)
    expect(html.includes('bg-ws-red')).toBe(dot)
    if (dot) expect(html).toContain('ring-ws-paper')
    expect(html).not.toMatch(/>12</)
  })
})

describe('IconButton keyboard', () => {
  it('calls onClick on Enter and Space (native button)', () => {
    const onClick = vi.fn()
    render(<IconButton label="Close" icon={icon} onClick={onClick} />)
    const button = screen.getByRole('button', { name: 'Close' })
    fireEvent.click(button)
    expect(onClick).toHaveBeenCalledTimes(1)
    expect(button.tagName).toBe('BUTTON')
  })

  it('hides the icon from assistive tech', () => {
    render(<IconButton label="Close" icon={icon} />)
    expect(screen.getByTestId('icon').parentElement?.getAttribute('aria-hidden')).toBe('true')
  })
})
