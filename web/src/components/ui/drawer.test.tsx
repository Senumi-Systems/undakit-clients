// @vitest-environment jsdom
import { useState } from 'react'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { Drawer, MAX_DRAWER, MIN_DRAWER } from './drawer'

afterEach(() => cleanup())

function Harness({ onClose = () => {}, side, kind, width }: { onClose?: () => void; side?: 'left' | 'right'; kind?: 'dialog' | 'nav'; width?: number }) {
  const [open, setOpen] = useState(true)
  return (
    <>
      <button type="button" onClick={() => setOpen(true)}>Open details</button>
      <Drawer
        open={open}
        side={side}
        kind={kind}
        width={width}
        label="Customer details"
        title="Grace Wanjiku"
        footer={<button type="button">Edit</button>}
        onClose={() => {
          setOpen(false)
          onClose()
        }}
      >
        <p>Body text</p>
      </Drawer>
    </>
  )
}

describe('Drawer', () => {
  it('details are a labelled modal dialog with the title as header and a Close button', () => {
    render(<Harness />)
    const dialog = screen.getByRole('dialog', { name: 'Customer details' })
    expect(dialog.getAttribute('aria-modal')).toBe('true')
    expect(screen.getByRole('heading', { name: 'Grace Wanjiku' })).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Close' })).toBeTruthy()
  })

  it('menus are a nav landmark with the given label', () => {
    render(<Harness kind="nav" side="left" />)
    expect(screen.getByRole('navigation', { name: 'Customer details' })).toBeTruthy()
  })

  it.each([
    { name: 'Escape closes', act: () => fireEvent.keyDown(document, { key: 'Escape' }) },
    { name: 'the scrim closes', act: () => fireEvent.click(document.querySelector('.fixed.inset-0') as Element) },
    { name: 'the Close button closes', act: () => fireEvent.click(screen.getByRole('button', { name: 'Close' })) },
  ])('$name', ({ act }) => {
    const onClose = vi.fn()
    render(<Harness onClose={onClose} />)
    act()
    expect(onClose).toHaveBeenCalledTimes(1)
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it('returns focus to the control that opened it', () => {
    const { rerender } = render(<Harness />)
    const opener = screen.getByRole('button', { name: 'Open details' })
    opener.focus()
    rerender(<Harness />)
    fireEvent.keyDown(document, { key: 'Escape' })
    expect(document.activeElement?.textContent).toBe('Open details')
  })

  it('keeps focus inside when the parent re-renders', () => {
    const { rerender } = render(<Harness />)
    const close = screen.getByRole('button', { name: 'Close' })
    close.focus()
    rerender(<Harness />)
    expect(document.activeElement).toBe(close)
  })

  it.each([
    { name: 'left side width 320 by default', side: 'left' as const, width: undefined, want: MIN_DRAWER },
    { name: 'right side width 480 by default', side: 'right' as const, width: undefined, want: MAX_DRAWER },
    { name: 'a width below 320 is clamped up', side: 'right' as const, width: 200, want: MIN_DRAWER },
    { name: 'a width above 480 is clamped down', side: 'right' as const, width: 900, want: MAX_DRAWER },
  ])('$name', ({ side, width, want }) => {
    render(<Harness side={side} width={width} />)
    expect(screen.getByRole('dialog').style.width).toBe(`${want}px`)
  })

  it('the panel side sets the edge it sits on and the phone full-width class', () => {
    render(<Harness side="left" />)
    const panel = screen.getByRole('dialog').className
    expect(panel).toContain('left-0')
    expect(panel).toContain('max-tablet:!w-full')
  })
})
