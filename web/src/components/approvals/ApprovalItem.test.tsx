// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import type { RequestView } from '@/generated/engine-v2'
import { ApprovalItem } from './ApprovalItem'

afterEach(() => {
  cleanup()
  document.body.style.overflow = ''
})

const request = {
  id: 'REQ-0001',
  title: 'Discount of 15%',
  message: 'DSC-0007 by Joseph Kariuki.',
  requester: 'joseph.kariuki',
  revision: '1',
  created_at: '2026-11-16T08:05:00.000Z',
  updated_at: '2026-11-16T08:05:00.000Z',
  status: 'pending',
  kind: 'approval',
  allowed_responses: ['approve', 'reject'],
  assignments: [],
} as unknown as RequestView

function renderItem(overrides: Partial<Parameters<typeof ApprovalItem>[0]> = {}) {
  const handlers = { onApprove: vi.fn(), onRejectOpenChange: vi.fn(), onReject: vi.fn() }
  const view = render(<ApprovalItem request={request} folding={false} busy={false} rejecting={false} {...handlers} {...overrides} />)
  return { ...view, handlers }
}

describe('ApprovalItem', () => {
  it('shows the title, who asked and why, and Reject before the primary Approve', () => {
    renderItem()
    expect(screen.getByRole('heading', { name: 'Discount of 15%' })).toBeTruthy()
    expect(screen.getByText('DSC-0007 by Joseph Kariuki.')).toBeTruthy()
    expect(screen.getByText(/Joseph \(joseph\.kariuki\)/)).toBeTruthy()
    const buttons = screen.getAllByRole('button').map((el) => el.textContent)
    expect(buttons.indexOf('RejectR')).toBeLessThan(buttons.indexOf('ApproveA'))
  })

  it('Approve calls back once', () => {
    const { handlers } = renderItem()
    fireEvent.click(screen.getByRole('button', { name: /Approve/ }))
    expect(handlers.onApprove).toHaveBeenCalledTimes(1)
  })

  it('folding fades the content first and then collapses the row', () => {
    const { container } = renderItem({ folding: true })
    const article = container.querySelector('article')
    expect(article?.className).toContain('opacity-0')
    expect(container.firstElementChild?.className).toContain('grid-rows-[0fr]')
    expect(container.firstElementChild?.className).toContain('delay-[160ms]')
  })

  it('Reject opens the reason field in the row, not a dialog', () => {
    const { handlers } = renderItem()
    fireEvent.click(screen.getByRole('button', { name: /^Reject/ }))
    expect(handlers.onRejectOpenChange).toHaveBeenCalledWith(true)
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it('shows the reason field with the reject and cancel actions and hides Approve', () => {
    renderItem({ rejecting: true })
    expect(screen.getByLabelText(/Why are you rejecting it\? They’ll see this\. \(required\)/)).toBeTruthy()
    expect(screen.getByRole('button', { name: /Cancel/ })).toBeTruthy()
    expect(screen.getByRole('button', { name: /Reject request/ })).toBeTruthy()
    expect(screen.queryByRole('button', { name: /^Approve/ })).toBeNull()
  })

  it('moves focus to the reason field when it opens', () => {
    renderItem({ rejecting: true })
    expect(document.activeElement).toBe(screen.getByLabelText(/Why are you rejecting it/))
  })

  it('counts the reason characters live', () => {
    renderItem({ rejecting: true })
    const field = screen.getByLabelText(/Why are you rejecting it/)
    fireEvent.change(field, { target: { value: 'Too much' } })
    expect(screen.getByText('8 of 10 characters')).toBeTruthy()
  })

  it('Esc cancels without sending', () => {
    const { handlers } = renderItem({ rejecting: true })
    fireEvent.keyDown(screen.getByLabelText(/Why are you rejecting it/), { key: 'Escape' })
    expect(handlers.onRejectOpenChange).toHaveBeenCalledWith(false)
    expect(handlers.onReject).not.toHaveBeenCalled()
  })

  it('Cancel closes the field without sending', () => {
    const { handlers } = renderItem({ rejecting: true })
    fireEvent.click(screen.getByRole('button', { name: /Cancel/ }))
    expect(handlers.onRejectOpenChange).toHaveBeenCalledWith(false)
    expect(handlers.onReject).not.toHaveBeenCalled()
  })

  it.each([
    ['too short to send', 'Too much', false],
    ['long enough to send', '  Too much discount for a bulk order  ', true],
  ])('reject reason of %s', (_case, reason, sent) => {
    const { handlers } = renderItem({ rejecting: true })
    fireEvent.change(screen.getByLabelText(/Why are you rejecting it/), { target: { value: reason } })
    fireEvent.click(screen.getByRole('button', { name: /Reject request/ }))
    if (sent) {
      expect(handlers.onReject).toHaveBeenCalledWith('Too much discount for a bulk order')
    } else {
      expect(handlers.onReject).not.toHaveBeenCalled()
      expect(screen.getByRole('alert').textContent).toBe('Say why in a few words, at least 10 letters. Joseph will read it.')
    }
  })

  it('Enter sends the reason and Shift+Enter does not', () => {
    const { handlers } = renderItem({ rejecting: true })
    const field = screen.getByLabelText(/Why are you rejecting it/)
    fireEvent.change(field, { target: { value: 'Too much discount for a bulk order' } })
    fireEvent.keyDown(field, { key: 'Enter', shiftKey: true })
    expect(handlers.onReject).not.toHaveBeenCalled()
    fireEvent.keyDown(field, { key: 'Enter' })
    expect(handlers.onReject).toHaveBeenCalledWith('Too much discount for a bulk order')
  })
})
