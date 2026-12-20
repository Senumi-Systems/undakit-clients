// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { renderToStaticMarkup } from 'react-dom/server'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { AppliedChip, Chip } from './chip'

describe('Chip', () => {
  afterEach(cleanup)

  it.each([
    { name: 'is a native button that does not submit forms', check: (button: HTMLElement) => button.getAttribute('type') === 'button' },
    { name: 'reports its toggle state with aria-pressed', check: (button: HTMLElement) => button.getAttribute('aria-pressed') === 'true' },
  ])('$name', ({ check }) => {
    render(<Chip pressed>All</Chip>)
    expect(check(screen.getByRole('button', { name: 'All' }))).toBe(true)
  })

  it.each([
    { pressed: true, token: 'border-ws-accent bg-ws-sel' },
    { pressed: false, token: 'border-ws-line-2 bg-ws-paper' },
  ])('pressed $pressed draws the matching border and fill', ({ pressed, token }) => {
    expect(renderToStaticMarkup(<Chip pressed={pressed}>Owes money</Chip>)).toContain(token)
  })

  it.each([
    { size: 'default' as const, token: 'h-8' },
    { size: 'sm' as const, token: 'min-h-[30px]' },
  ])('size $size uses $token', ({ size, token }) => {
    expect(renderToStaticMarkup(<Chip pressed={false} size={size}>Today</Chip>)).toContain(token)
  })

  it('shows the count after the label in ink-3', () => {
    render(<Chip pressed={false} count={3}>Owes money</Chip>)
    const count = screen.getByText('3')
    expect(count.className).toContain('text-ws-ink-3')
    expect(screen.getByRole('button').textContent).toBe('Owes money3')
  })

  it('calls onClick when toggled', () => {
    const onClick = vi.fn()
    render(<Chip pressed={false} onClick={onClick}>Wholesale</Chip>)
    fireEvent.click(screen.getByRole('button', { name: 'Wholesale' }))
    expect(onClick).toHaveBeenCalledTimes(1)
  })
})

describe('AppliedChip', () => {
  afterEach(cleanup)

  const text = 'Owes is more than KES 1,000'

  it.each([
    { name: 'the text carries the full sentence as its title', check: () => screen.getByRole('button', { name: text }).getAttribute('title') === text },
    { name: 'the text is truncated at 220 px', check: () => screen.getByRole('button', { name: text }).className.includes('max-w-[220px] truncate') },
    { name: 'the remove button is named after the rule', check: () => screen.getByRole('button', { name: `Remove filter ${text}` }) !== null },
  ])('$name', ({ check }) => {
    render(<AppliedChip text={text} onOpen={() => undefined} onRemove={() => undefined} />)
    expect(check()).toBe(true)
  })

  it('opens the builder from the text and removes from the x', () => {
    const onOpen = vi.fn()
    const onRemove = vi.fn()
    render(<AppliedChip text={text} onOpen={onOpen} onRemove={onRemove} />)
    fireEvent.click(screen.getByRole('button', { name: text }))
    fireEvent.click(screen.getByRole('button', { name: `Remove filter ${text}` }))
    expect(onOpen).toHaveBeenCalledTimes(1)
    expect(onRemove).toHaveBeenCalledTimes(1)
  })
})
