// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { matchShortcut, shortcutProps, SHORTCUTS } from '@/lib/register-shortcuts'
import { useRegisterShortcuts, type ShortcutHandlers } from './useRegisterShortcuts'

function Harness({ handlers, children }: { handlers: ShortcutHandlers; children?: React.ReactNode }) {
  useRegisterShortcuts(handlers)
  return <><input data-scan-field aria-label="Scan" />{children}</>
}

const handlers = () => ({ charge: vi.fn(), voidLast: vi.fn(), incrementLast: vi.fn(), decrementLast: vi.fn(), help: vi.fn() })
const press = (key: string, init: KeyboardEventInit = {}, target: Element = document.activeElement ?? document.body) =>
  fireEvent.keyDown(target, { key, ...init })
afterEach(cleanup)

describe('register keymap', () => {
  it('binds no printable key and never plain Enter or Tab', () => {
    for (const { chords } of SHORTCUTS) {
      for (const chord of chords) {
        expect(chord.key.length).toBeGreaterThan(1)
        if (chord.key === 'Enter' || chord.key === 'Tab') expect(chord.ctrl).toBe(true)
      }
    }
    for (const key of ['a', '1', '.', ' ', 'Enter', 'Tab', 'Backspace', 'ArrowUp']) {
      expect(matchShortcut({ key, ctrlKey: false, altKey: false, metaKey: false, shiftKey: false })).toBeUndefined()
    }
    expect(matchShortcut({ key: 'F2', ctrlKey: false, altKey: false, metaKey: false, shiftKey: true })).toBeUndefined()
  })
})

describe('useRegisterShortcuts', () => {
  it('runs the handler for each key, with the scan field focused', () => {
    const h = handlers()
    render(<Harness handlers={h} />)
    screen.getByLabelText('Scan').focus()
    press('F9'); press('Enter', { ctrlKey: true }); press('F4')
    press('Backspace', { ctrlKey: true }); press('ArrowUp', { ctrlKey: true }); press('ArrowDown', { ctrlKey: true }); press('F1')
    expect([h.charge, h.voidLast, h.incrementLast, h.decrementLast, h.help].map((fn) => fn.mock.calls.length)).toEqual([3, 1, 1, 1, 1])
  })

  it('clicks the enabled marked control for hold, recall and exact, and completes only when ready', () => {
    const hold = vi.fn(); const recall = vi.fn(); const exact = vi.fn(); const complete = vi.fn(); const charge = vi.fn()
    const { rerender } = render(
      <Harness handlers={{ charge }}>
        <button {...shortcutProps('hold')} onClick={hold}>Hold</button>
        <button {...shortcutProps('recall')} onClick={recall}>Held</button>
        <button {...shortcutProps('exact')} onClick={exact}>Exact</button>
        <button data-shortcut="complete" disabled onClick={complete}>Complete</button>
      </Harness>,
    )
    press('F2'); press('F3'); press('F5'); press('F9')
    expect([hold, recall, exact, complete, charge].map((fn) => fn.mock.calls.length)).toEqual([1, 1, 1, 0, 1])
    rerender(<Harness handlers={{ charge }}><button data-shortcut="complete" onClick={complete}>Complete</button></Harness>)
    press('F9')
    expect([complete, charge].map((fn) => fn.mock.calls.length)).toEqual([1, 1])
  })

  it('ignores actions while a dialog is open, except help, and when the sheet field is edited', () => {
    const h = handlers()
    render(<Harness handlers={h}><div role="dialog"><input aria-label="Note" /></div></Harness>)
    press('F9'); press('Backspace', { ctrlKey: true })
    expect(h.charge).not.toHaveBeenCalled()
    expect(h.voidLast).not.toHaveBeenCalled()
    press('F1')
    expect(h.help).toHaveBeenCalledTimes(1)
  })

  it('does not act inside an edited field of the modal cart sheet', () => {
    const h = handlers()
    render(<Harness handlers={h}><aside data-register-region="side" role="dialog" aria-modal="true"><input aria-label="Amount" /></aside></Harness>)
    press('F9', {}, screen.getByLabelText('Amount'))
    expect(h.charge).not.toHaveBeenCalled()
    press('F9', {}, screen.getByLabelText('Scan'))
    expect(h.charge).toHaveBeenCalledTimes(1)
  })

  it('keeps Ctrl+Backspace for editing text in a field that has text', async () => {
    const h = handlers()
    render(<Harness handlers={h} />)
    const field = screen.getByLabelText('Scan') as HTMLInputElement
    await userEvent.type(field, '60')
    press('Backspace', { ctrlKey: true })
    expect(h.voidLast).not.toHaveBeenCalled()
    fireEvent.change(field, { target: { value: '' } })
    press('Backspace', { ctrlKey: true })
    expect(h.voidLast).toHaveBeenCalledTimes(1)
  })

  it('leaves a scanner burst and its Enter to the scan field', async () => {
    const h = handlers()
    const onEnter = vi.fn()
    render(<Harness handlers={h} />)
    const field = screen.getByLabelText('Scan') as HTMLInputElement
    field.addEventListener('keydown', (event) => { if (event.key === 'Enter') onEnter(event.defaultPrevented) })
    field.focus()
    await userEvent.keyboard('6001234567890{Enter}')
    expect(field.value).toBe('6001234567890')
    expect(onEnter).toHaveBeenCalledWith(false)
    for (const fn of Object.values(h)) expect(fn).not.toHaveBeenCalled()
  })

  it('returns focus to the scan field on Esc when no dialog is open', () => {
    render(<Harness handlers={handlers()}><button>Other</button></Harness>)
    screen.getByText('Other').focus()
    press('Escape')
    expect(document.activeElement).toBe(screen.getByLabelText('Scan'))
  })
})
