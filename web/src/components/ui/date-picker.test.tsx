// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { Field } from './field'
import { DatePicker, type DatePickerProps } from './date-picker'

function renderPicker(props: Partial<DatePickerProps> = {}) {
  const onChange = vi.fn()
  render(<DatePicker id="due" label="Due date" value="2026-11-17" mode="date" onChange={onChange} {...props} />)
  return onChange
}

function openPicker() {
  fireEvent.click(document.getElementById('due') as HTMLElement)
  return screen.getByRole('dialog', { name: 'Choose a date' })
}

describe('DatePicker', () => {
  afterEach(cleanup)

  it.each([
    { name: 'the field is a 36 px box with the ink focus ring', token: 'h-9' },
    { name: 'the field reserves the 16 px calendar icon slot', token: 'gap-2' },
    { name: 'the popover is 320 px with the card radius', token: 'w-80' },
    { name: 'the popover is a bottom sheet on phones', token: 'max-[760px]:rounded-[20px_20px_0_0]' },
    { name: 'the popover fades in with wsIn', token: 'ws-pop' },
  ])('$name', ({ token }) => {
    render(<DatePicker id="due" label="Due date" value="" mode="date" onChange={() => undefined} defaultOpen />)
    expect(document.body.innerHTML).toContain(token)
  })

  it.each([
    { value: '2026-11-30', mode: 'date' as const, want: 'Mon 30 Nov 2026' },
    { value: '', mode: 'date' as const, want: 'Pick a date' },
  ])('shows $value as "$want"', ({ value, mode, want }) => {
    renderPicker({ value, mode })
    expect(document.getElementById('due')?.textContent).toContain(want)
  })

  it('the field says it opens a dialog and names its value through the Field label', () => {
    render(
      <Field id="due" label="Due date">
        <DatePicker id="due" label="Due date" value="2026-11-30" mode="date" onChange={() => undefined} />
      </Field>,
    )
    const button = screen.getByRole('button', { name: /Due date.*Mon 30 Nov 2026/ })
    expect(button.getAttribute('aria-haspopup')).toBe('dialog')
    expect(button.getAttribute('aria-expanded')).toBe('false')
    expect(button.getAttribute('aria-labelledby')).toBe('due-label due-value')
  })

  it('weeks start on Monday and each day has a full date label', () => {
    renderPicker({ value: '2026-11-17' })
    const dialog = openPicker()
    const header = within(dialog).getByRole('grid').firstElementChild
    expect(header?.textContent).toBe('MoTuWeThFrSaSu')
    expect(within(dialog).getByRole('button', { name: /^17 November 2026/ }).getAttribute('aria-pressed')).toBe('true')
    expect(within(dialog).getByRole('button', { name: /^30 November 2026/ })).toBeTruthy()
  })

  it('days outside the shown month are blank, not buttons', () => {
    renderPicker({ value: '2026-11-17' })
    const dialog = openPicker()
    expect(within(dialog).queryByRole('button', { name: /^26 October 2026/ })).toBeNull()
    expect(within(dialog).queryByRole('button', { name: /^1 December 2026/ })).toBeNull()
    expect(within(dialog).getByRole('button', { name: /^1 November 2026/ })).toBeTruthy()
  })

  it('arrow keys still cross into the neighbouring month and move the shown month', () => {
    renderPicker({ value: '2026-11-01' })
    const dialog = openPicker()
    fireEvent.keyDown(within(dialog).getByRole('button', { name: /^1 November 2026/ }), { key: 'ArrowLeft' })
    expect(within(dialog).getByText('October 2026')).toBeTruthy()
    expect(document.activeElement?.getAttribute('aria-label')?.startsWith('31 October 2026')).toBe(true)
  })

  it('the month name is left-aligned and the month buttons are 32 px on the right', () => {
    renderPicker({ value: '2026-11-17' })
    const dialog = openPicker()
    const title = within(dialog).getByText('November 2026')
    expect(title.className).toContain('flex-1 text-sm font-bold')
    expect(within(dialog).getByRole('button', { name: 'Previous month' }).className).toContain('size-8')
    expect(within(dialog).getByRole('button', { name: 'Next month' }).className).toContain('size-8')
    fireEvent.click(within(dialog).getByRole('button', { name: 'Previous month' }))
    expect(within(dialog).getByText('October 2026')).toBeTruthy()
  })

  it('picking a day reports the stored date and closes the calendar', () => {
    const onChange = renderPicker({ value: '2026-11-17' })
    openPicker()
    fireEvent.click(screen.getByRole('button', { name: /^20 November 2026/ }))
    expect(onChange).toHaveBeenCalledWith('2026-11-20')
    expect(screen.queryByRole('dialog', { name: 'Choose a date' })).toBeNull()
  })

  it.each([
    { key: 'ArrowRight', to: '18 November 2026' },
    { key: 'ArrowLeft', to: '16 November 2026' },
    { key: 'ArrowDown', to: '24 November 2026' },
    { key: 'ArrowUp', to: '10 November 2026' },
    { key: 'PageDown', to: '17 December 2026' },
    { key: 'PageUp', to: '17 October 2026' },
  ])('$key moves focus to $to without picking', ({ key, to }) => {
    const onChange = renderPicker({ value: '2026-11-17' })
    const dialog = openPicker()
    fireEvent.keyDown(screen.getByRole('button', { name: /^17 November 2026/ }), { key })
    expect(document.activeElement?.getAttribute('aria-label')?.startsWith(to)).toBe(true)
    expect(onChange).not.toHaveBeenCalled()
    expect(dialog).toBeTruthy()
  })

  it('Escape closes and returns focus to the field', () => {
    renderPicker({ value: '2026-11-17' })
    const dialog = openPicker()
    fireEvent.keyDown(dialog, { key: 'Escape' })
    expect(screen.queryByRole('dialog', { name: 'Choose a date' })).toBeNull()
    expect(document.activeElement?.textContent).toContain('Tue 17 Nov 2026')
  })

  it('typing dd/mm/yyyy picks the date', () => {
    const onChange = renderPicker({ value: '2026-11-17' })
    const dialog = openPicker()
    fireEvent.change(within(dialog).getByRole('textbox', { name: 'Type a date' }), { target: { value: '05/12/2026' } })
    expect(onChange).toHaveBeenLastCalledWith('2026-12-05')
  })

  it.each([
    { label: 'Tomorrow', day: () => new Date(2026, 10, 18), want: '2026-11-18' },
    { label: 'In 2 weeks', day: () => new Date(2026, 11, 1), want: '2026-12-01' },
  ])('preset $label picks its day', ({ label, day, want }) => {
    const onChange = renderPicker({ value: '2026-11-17', presets: [{ label, day }] })
    openPicker()
    fireEvent.click(screen.getByRole('button', { name: label }))
    expect(onChange).toHaveBeenCalledWith(want)
  })

  it('datetime fields add a 24-hour time beside the date', () => {
    const onChange = renderPicker({ value: '2026-11-17T09:00', mode: 'datetime' })
    const dialog = openPicker()
    const time = within(dialog).getByLabelText('Time') as HTMLInputElement
    expect(time.value).toBe('09:00')
    fireEvent.change(time, { target: { value: '14:30' } })
    expect(onChange).toHaveBeenLastCalledWith('2026-11-17T14:30')
  })
})

describe('DatePicker popover placement', () => {
  afterEach(() => {
    cleanup()
    vi.restoreAllMocks()
    delete (HTMLElement.prototype as Partial<HTMLElement> & { offsetHeight?: number }).offsetHeight
  })

  function anchorAt(top: number) {
    const button = document.getElementById('due') as HTMLElement
    vi.spyOn(button, 'getBoundingClientRect').mockReturnValue({ top, bottom: top + 36, left: 120, right: 320, width: 200, height: 36, x: 120, y: top, toJSON: () => ({}) } as DOMRect)
  }

  it('is drawn outside the field, in the body, so cells and panels cannot clip it', () => {
    renderPicker()
    const dialog = openPicker()
    expect(dialog.parentElement).toBe(document.body)
    expect(dialog.className).toContain('fixed')
  })

  it('opens below the field when there is room', () => {
    Object.defineProperty(window, 'innerHeight', { configurable: true, value: 800 })
    renderPicker()
    anchorAt(100)
    const dialog = openPicker()
    expect(dialog.style.top).toBe('140px')
    expect(dialog.style.bottom).toBe('')
    expect(dialog.style.left).toBe('120px')
  })

  it('flips above the field when there is no room below', () => {
    Object.defineProperty(window, 'innerHeight', { configurable: true, value: 800 })
    Object.defineProperty(HTMLElement.prototype, 'offsetHeight', { configurable: true, get: () => 380 })
    renderPicker()
    anchorAt(640)
    const dialog = openPicker()
    expect(dialog.style.bottom).toBe('164px')
    expect(dialog.style.top).toBe('')
  })

  it('stays open when the person clicks inside it and closes on a click outside', () => {
    renderPicker()
    const dialog = openPicker()
    fireEvent.mouseDown(within(dialog).getByRole('button', { name: /^17 November 2026/ }))
    expect(screen.queryByRole('dialog', { name: 'Choose a date' })).not.toBeNull()
    fireEvent.mouseDown(document.body)
    expect(screen.queryByRole('dialog', { name: 'Choose a date' })).toBeNull()
  })

  it('shows a scrim behind the phone bottom sheet', () => {
    renderPicker()
    const dialog = openPicker()
    expect(dialog.previousElementSibling?.getAttribute('aria-hidden')).toBe('true')
    expect(dialog.previousElementSibling?.className).toContain('max-[760px]:block')
  })
})

describe('DatePicker help text', () => {
  afterEach(cleanup)

  it('says the keys and the typed entry in the same words the picker accepts', () => {
    renderPicker()
    const dialog = openPicker()
    expect(within(dialog).getByText('Arrow keys move a day; Page Up and Down move a month. You can also type a date like 30/11/2026.')).toBeTruthy()
    expect(within(dialog).getByRole('textbox', { name: 'Type a date' })).toBeTruthy()
  })
})
