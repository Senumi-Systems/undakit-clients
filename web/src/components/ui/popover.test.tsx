// @vitest-environment jsdom
import { useState } from 'react'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { MAX_WIDTH, MIN_WIDTH, Popover } from './popover'

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  window.innerWidth = 1024
})

/** The browser as a phone reports it: a touch screen, laid out at `innerWidth` (about 980 in "Desktop site" mode). */
function phone(innerWidth: number) {
  vi.stubGlobal('screen', { width: 390 })
  vi.stubGlobal('matchMedia', (query: string) => ({ matches: query === '(pointer: coarse)', addEventListener: () => undefined, removeEventListener: () => undefined }))
  window.innerWidth = innerWidth
}

function Harness({ kind = 'panel', width, sheet, onOpenChange }: { kind?: 'menu' | 'panel'; width?: number; sheet?: boolean; onOpenChange?: (open: boolean) => void }) {
  const [open, setOpen] = useState(false)
  const change = (next: boolean) => {
    setOpen(next)
    onOpenChange?.(next)
  }
  return (
    <Popover
      open={open}
      onOpenChange={change}
      kind={kind}
      width={width}
      sheet={sheet}
      label="Account"
      trigger={<button type="button" onClick={() => change(!open)}>Account</button>}
      footer={<button type="button">Done</button>}
    >
      <button type="button" role={kind === 'menu' ? 'menuitem' : undefined}>Your profile</button>
      <button type="button" role={kind === 'menu' ? 'menuitem' : undefined}>Keyboard shortcuts</button>
      <button type="button" role={kind === 'menu' ? 'menuitem' : undefined}>Sign out</button>
    </Popover>
  )
}

const trigger = () => screen.getByRole('button', { name: 'Account' })

describe('Popover', () => {
  it('names the trigger and exposes expanded and haspopup state', () => {
    render(<Harness />)
    expect(trigger().getAttribute('aria-expanded')).toBe('false')
    expect(trigger().getAttribute('aria-haspopup')).toBe('dialog')
    fireEvent.click(trigger())
    expect(trigger().getAttribute('aria-expanded')).toBe('true')
    expect(trigger().getAttribute('aria-controls')).toBe(screen.getByRole('dialog').id)
  })

  it.each([
    { name: 'menu uses role=menu and menuitems', kind: 'menu' as const, role: 'menu', haspopup: 'menu' },
    { name: 'panel uses role=dialog', kind: 'panel' as const, role: 'dialog', haspopup: 'dialog' },
  ])('$name', ({ kind, role, haspopup }) => {
    render(<Harness kind={kind} />)
    fireEvent.click(trigger())
    expect(screen.getByRole(role, { name: 'Account' })).toBeTruthy()
    expect(trigger().getAttribute('aria-haspopup')).toBe(haspopup)
  })

  it.each([
    { name: 'ArrowDown moves to the next item', keys: ['ArrowDown'], focused: 'Keyboard shortcuts' },
    { name: 'ArrowUp wraps to the last item', keys: ['ArrowUp'], focused: 'Sign out' },
    { name: 'End goes to the last item', keys: ['End'], focused: 'Sign out' },
    { name: 'Home returns to the first item', keys: ['End', 'Home'], focused: 'Your profile' },
  ])('menu: $name', ({ keys, focused }) => {
    render(<Harness kind="menu" />)
    fireEvent.click(trigger())
    const menu = screen.getByRole('menu')
    for (const key of keys) fireEvent.keyDown(menu, { key })
    expect(document.activeElement?.textContent).toBe(focused)
  })

  it('Escape closes and returns focus to the trigger', () => {
    const onOpenChange = vi.fn()
    render(<Harness onOpenChange={onOpenChange} />)
    fireEvent.click(trigger())
    fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' })
    expect(onOpenChange).toHaveBeenLastCalledWith(false)
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(document.activeElement).toBe(trigger())
  })

  it('an outside pointer press closes it; a press inside does not', () => {
    const onOpenChange = vi.fn()
    render(<><span>outside</span><Harness onOpenChange={onOpenChange} /></>)
    fireEvent.click(trigger())
    fireEvent.pointerDown(screen.getByRole('dialog'))
    expect(onOpenChange).not.toHaveBeenCalledWith(false)
    fireEvent.pointerDown(screen.getByText('outside'))
    expect(onOpenChange).toHaveBeenLastCalledWith(false)
  })

  it.each([
    { name: 'below the minimum is clamped up', width: 120, want: MIN_WIDTH },
    { name: 'above the maximum is clamped down', width: 2000, want: MAX_WIDTH },
    { name: 'inside the range is kept', width: 420, want: 420 },
  ])('width $name', ({ width, want }) => {
    // jsdom has no layout: report the styled width as the offset width, as a browser does.
    const original = Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'offsetWidth')
    Object.defineProperty(HTMLElement.prototype, 'offsetWidth', { configurable: true, get() { return parseFloat(this.style.width) || 0 } })
    try {
      render(<Harness width={width} />)
      fireEvent.click(trigger())
      expect(screen.getByRole('dialog').style.width).toBe(`${want}px`)
    } finally {
      if (original) Object.defineProperty(HTMLElement.prototype, 'offsetWidth', original)
    }
  })

  it('phones: menus dock above the tab bar', () => {
    render(<Harness kind="menu" />)
    fireEvent.click(trigger())
    expect(screen.getByRole('menu').className).toContain('max-tablet:bottom-[72px]')
  })

  it.each([
    ['a phone', 390, true],
    ['a phone in Desktop site mode', 980, true],
    ['a desktop', 1280, false],
  ])('field panels rise as a bottom sheet on %s', (_name, innerWidth, sheet) => {
    if (innerWidth < 1280) phone(innerWidth)
    else window.innerWidth = innerWidth
    render(<Harness kind="panel" sheet />)
    fireEvent.click(trigger())
    const panel = screen.getByRole('dialog')
    expect(panel.className.split(' ').includes('rounded-t-[20px]')).toBe(sheet)
    expect(panel.className.split(' ').includes('max-h-[92%]')).toBe(sheet)
    // A sheet drops the anchored placement; an anchored panel keeps its computed width.
    if (sheet) expect(panel.getAttribute('style') ?? '').toBe('')
    else expect(panel.getAttribute('style')).toContain('width')
  })

  it('shows the title row and footer', () => {
    render(<Harness />)
    fireEvent.click(trigger())
    expect(screen.getByText('Account', { selector: 'strong' })).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Done' })).toBeTruthy()
  })
})
