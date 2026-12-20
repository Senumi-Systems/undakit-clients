// @vitest-environment jsdom
import { useState } from 'react'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { ConfirmDialog } from './confirm-dialog'

afterEach(() => {
  cleanup()
  document.body.style.overflow = ''
})

interface HarnessProps {
  variant?: 'destructive' | 'default'
  audited?: boolean
  confirmDisabled?: boolean
  loading?: boolean
  onConfirm?: (reason?: string) => void
  onOpenChange?: (open: boolean) => void
}

function Harness({ variant = 'destructive', audited = false, confirmDisabled, loading, onConfirm = () => {}, onOpenChange = () => {} }: HarnessProps) {
  const [open, setOpen] = useState(true)
  return (
    <>
      <button type="button">Opener</button>
      <ConfirmDialog
        open={open}
        onOpenChange={(next) => {
          setOpen(next)
          onOpenChange(next)
        }}
        title="Delete 3 customers?"
        description="Their sales stay, without a customer name."
        confirmLabel="Delete 3 customers"
        variant={variant}
        audited={audited ? { label: 'Reason for the change' } : undefined}
        onConfirm={onConfirm}
        confirmDisabled={confirmDisabled}
        loading={loading}
      />
    </>
  )
}

const confirmButton = (name: string) => screen.getByRole('button', { name })

describe('ConfirmDialog roles and labels', () => {
  it.each([
    { name: 'destructive is an alertdialog', variant: 'destructive' as const, role: 'alertdialog' },
    { name: 'default is a dialog', variant: 'default' as const, role: 'dialog' },
  ])('$name', ({ variant, role }) => {
    render(<Harness variant={variant} />)
    const dialog = screen.getByRole(role, { name: 'Delete 3 customers?' })
    expect(dialog.getAttribute('aria-modal')).toBe('true')
    expect(dialog.getAttribute('aria-describedby')).toBeTruthy()
  })

  it.each([
    { name: 'the confirm button repeats the verb in filled red', variant: 'destructive' as const, cls: 'bg-ws-red' },
    { name: 'a plain confirm is the primary button', variant: 'default' as const, cls: 'bg-ws-action' },
  ])('$name', ({ variant, cls }) => {
    render(<Harness variant={variant} />)
    expect(confirmButton('Delete 3 customers').className).toContain(cls)
  })
})

describe('ConfirmDialog dismissal and submit', () => {
  it.each([
    { name: 'Escape cancels', act: () => fireEvent.keyDown(document, { key: 'Escape' }) },
    { name: 'Cancel closes', act: () => fireEvent.click(screen.getByRole('button', { name: 'Cancel' })) },
  ])('$name', ({ act }) => {
    const onOpenChange = vi.fn()
    render(<Harness onOpenChange={onOpenChange} />)
    act()
    expect(onOpenChange).toHaveBeenCalledWith(false)
    expect(screen.queryByRole('alertdialog')).toBeNull()
  })

  it('confirm calls onConfirm once', () => {
    const onConfirm = vi.fn()
    render(<Harness onConfirm={onConfirm} />)
    fireEvent.click(confirmButton('Delete 3 customers'))
    expect(onConfirm).toHaveBeenCalledTimes(1)
  })

  it.each([
    { name: 'confirmDisabled blocks the button', props: { confirmDisabled: true } },
    { name: 'loading blocks the button', props: { loading: true } },
  ])('$name', ({ props }) => {
    const onConfirm = vi.fn()
    render(<Harness onConfirm={onConfirm} {...props} />)
    fireEvent.click(confirmButton('Delete 3 customers'))
    expect(onConfirm).not.toHaveBeenCalled()
  })

  it('tab wraps from the last control to the first and back', () => {
    render(<Harness />)
    const first = screen.getByRole('button', { name: 'Cancel' })
    const last = confirmButton('Delete 3 customers')
    last.focus()
    fireEvent.keyDown(last.closest('form') as HTMLElement, { key: 'Tab' })
    expect(document.activeElement).toBe(first)
    fireEvent.keyDown(first.closest('form') as HTMLElement, { key: 'Tab', shiftKey: true })
    expect(document.activeElement).toBe(last)
  })

  it('returns focus to the opener when it closes', () => {
    const { rerender } = render(<Harness />)
    const opener = screen.getByRole('button', { name: 'Opener' })
    opener.focus()
    rerender(<Harness />)
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }))
    expect(document.activeElement).toBe(opener)
  })

  it('locks body scroll while open and restores it', () => {
    render(<Harness />)
    expect(document.body.style.overflow).toBe('hidden')
    cleanup()
    expect(document.body.style.overflow).toBe('')
  })
})

describe('ConfirmDialog audited reason', () => {
  it('focuses the reason field and keeps the confirm disabled until 10 characters', () => {
    render(<Harness audited />)
    expect(document.activeElement?.tagName).toBe('TEXTAREA')
    const confirm = confirmButton('Delete 3 customers')
    expect(confirm.hasAttribute('disabled')).toBe(true)
    const field = screen.getByRole('textbox', { name: 'Reason for the change (required)' })
    fireEvent.change(field, { target: { value: 'too short' } })
    expect(screen.getByText('9 of 10')).toBeTruthy()
    expect(confirm.hasAttribute('disabled')).toBe(true)
    fireEvent.change(field, { target: { value: 'Customer moved shop' } })
    expect(screen.getByText('19 of 10')).toBeTruthy()
    expect(confirm.hasAttribute('disabled')).toBe(false)
  })

  it('shows an error after leaving a short reason', () => {
    render(<Harness audited />)
    const field = screen.getByRole('textbox', { name: 'Reason for the change (required)' })
    fireEvent.change(field, { target: { value: 'short' } })
    fireEvent.blur(field)
    expect(screen.getByRole('alert').textContent).toBe('Add at least 10 characters.')
    expect(field.getAttribute('aria-invalid')).toBe('true')
  })

  it('passes the trimmed reason to onConfirm', () => {
    const onConfirm = vi.fn()
    render(<Harness audited onConfirm={onConfirm} />)
    fireEvent.change(screen.getByRole('textbox', { name: 'Reason for the change (required)' }), { target: { value: '  Customer moved shop  ' } })
    fireEvent.click(confirmButton('Delete 3 customers'))
    expect(onConfirm).toHaveBeenCalledWith('Customer moved shop')
  })
})

describe('ConfirmDialog initial focus', () => {
  it.each([
    { name: 'a destructive confirm starts on Cancel', variant: 'destructive' as const, expected: 'Cancel' },
    { name: 'a plain confirm starts on the primary button', variant: 'default' as const, expected: 'Delete 3 customers' },
  ])('$name', ({ variant, expected }) => {
    render(<Harness variant={variant} />)
    expect(document.activeElement).toBe(screen.getByRole('button', { name: expected }))
  })

  it.each([
    { name: 'a destructive audited dialog starts in the reason field', variant: 'destructive' as const },
    { name: 'a plain audited dialog starts in the reason field', variant: 'default' as const },
  ])('$name', ({ variant }) => {
    render(<Harness audited variant={variant} />)
    expect(document.activeElement?.tagName).toBe('TEXTAREA')
  })

  it('a destructive dialog with its own input starts in that input, not Cancel', () => {
    render(
      <ConfirmDialog open onOpenChange={() => {}} title="Rename?" description="Pick a name." variant="destructive" onConfirm={() => {}}>
        <input aria-label="New name" />
      </ConfirmDialog>,
    )
    expect(document.activeElement).toBe(screen.getByRole('textbox', { name: 'New name' }))
  })
})

describe('ConfirmDialog keyboard submit in the reason field', () => {
  it.each([
    { name: 'Ctrl+Enter submits a valid reason', key: { key: 'Enter', ctrlKey: true }, reason: 'Customer moved shop', called: true },
    { name: '⌘+Enter submits a valid reason', key: { key: 'Enter', metaKey: true }, reason: 'Customer moved shop', called: true },
    { name: 'Ctrl+Enter does not submit a short reason', key: { key: 'Enter', ctrlKey: true }, reason: 'too short', called: false },
    { name: 'plain Enter adds a newline and does not submit', key: { key: 'Enter' }, reason: 'Customer moved shop', called: false },
  ])('$name', ({ key, reason, called }) => {
    const onConfirm = vi.fn()
    render(<Harness audited onConfirm={onConfirm} />)
    const field = screen.getByRole('textbox', { name: 'Reason for the change (required)' })
    fireEvent.change(field, { target: { value: reason } })
    fireEvent.keyDown(field, key)
    expect(onConfirm).toHaveBeenCalledTimes(called ? 1 : 0)
    if (called) expect(onConfirm).toHaveBeenCalledWith(reason)
  })
})
