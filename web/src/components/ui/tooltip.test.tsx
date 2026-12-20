// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { HOVER_DELAY_MS, Tooltip } from './tooltip'
import { IconButton } from './icon-button'

function setHoverNone(none: boolean) {
  window.matchMedia = ((query: string) => ({
    matches: query === '(hover: none)' ? none : false,
    media: query,
    addEventListener: () => {},
    removeEventListener: () => {},
  })) as unknown as typeof window.matchMedia
}

// The wrapper span owns the pointer and focus handlers; the button is its child.
const wrapperOf = (name: string) => screen.getByRole('button', { name }).parentElement as HTMLElement

// Keyboard focus: a key press comes first, as it does when a person tabs to the control.
function keyboardFocus(element: Element) {
  fireEvent.keyDown(element, { key: 'Tab' })
  fireEvent.focus(element)
}

describe('Tooltip', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    setHoverNone(false)
  })
  afterEach(() => {
    cleanup()
    vi.useRealTimers()
  })

  it('hover opens only after the 400 ms delay', () => {
    render(<Tooltip label="Notifications, 3 unread"><button type="button">Bell</button></Tooltip>)
    fireEvent.pointerEnter(wrapperOf('Bell'))
    expect(screen.queryByRole('tooltip')).toBeNull()
    act(() => {
      vi.advanceTimersByTime(HOVER_DELAY_MS)
    })
    expect(screen.getByRole('tooltip').textContent).toContain('Notifications, 3 unread')
    expect(screen.getByRole('button', { name: 'Bell' }).getAttribute('aria-describedby')).toBe(screen.getByRole('tooltip').id)
  })

  it('keyboard focus opens at once', () => {
    render(<Tooltip label="Save"><button type="button">Save</button></Tooltip>)
    keyboardFocus(screen.getByRole('button', { name: 'Save' }))
    expect(screen.getByRole('tooltip').textContent).toBe('Save')
  })

  it('focus that follows a pointer press does not open it', () => {
    render(<Tooltip label="Close"><button type="button">Close</button></Tooltip>)
    const button = screen.getByRole('button', { name: 'Close' })
    fireEvent.pointerDown(button)
    fireEvent.focus(button)
    expect(screen.queryByRole('tooltip')).toBeNull()
  })

  it('pointer leave hides at once', () => {
    render(<Tooltip label="Save"><button type="button">Save</button></Tooltip>)
    keyboardFocus(screen.getByRole('button', { name: 'Save' }))
    fireEvent.pointerLeave(wrapperOf('Save'))
    expect(screen.queryByRole('tooltip')).toBeNull()
  })

  it('Escape hides and removes aria-describedby', () => {
    render(<Tooltip label="Save"><button type="button">Save</button></Tooltip>)
    const button = screen.getByRole('button', { name: 'Save' })
    keyboardFocus(button)
    fireEvent.keyDown(wrapperOf('Save'), { key: 'Escape' })
    expect(screen.queryByRole('tooltip')).toBeNull()
    expect(button.hasAttribute('aria-describedby')).toBe(false)
  })

  it('disabled never opens', () => {
    render(<Tooltip label="Delete" disabled><button type="button" disabled>Delete</button></Tooltip>)
    keyboardFocus(screen.getByRole('button', { name: 'Delete' }))
    fireEvent.pointerEnter(wrapperOf('Delete'))
    act(() => {
      vi.advanceTimersByTime(HOVER_DELAY_MS)
    })
    expect(screen.queryByRole('tooltip')).toBeNull()
  })

  it('touch (hover: none) never opens on hover', () => {
    setHoverNone(true)
    render(<Tooltip label="Delete"><button type="button">Delete</button></Tooltip>)
    fireEvent.pointerEnter(wrapperOf('Delete'))
    act(() => {
      vi.advanceTimersByTime(HOVER_DELAY_MS)
    })
    expect(screen.queryByRole('tooltip')).toBeNull()
  })

  it('shows the shortcut as an inverse Kbd on a design-book bubble', () => {
    render(<Tooltip label="Search" shortcut={['Ctrl', 'K']}><button type="button">Search</button></Tooltip>)
    keyboardFocus(screen.getByRole('button', { name: 'Search' }))
    const bubble = screen.getByRole('tooltip')
    expect(bubble.className).toContain('bg-ws-ink')
    expect(bubble.className).toContain('text-ws-paper')
    expect(bubble.className).toContain('rounded-[8px]')
    expect(bubble.querySelectorAll('kbd')).toHaveLength(2)
  })

  it('IconButton has no native title and shows its label as the tooltip', () => {
    render(<IconButton label="Close" icon={<span>x</span>} />)
    const button = screen.getByRole('button', { name: 'Close' })
    expect(button.hasAttribute('title')).toBe(false)
    keyboardFocus(button)
    expect(screen.getByRole('tooltip').textContent).toBe('Close')
  })
})
