// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { PLAN_EXPIRY_MS, PlanApprovalCard, type PlanApprovalCardProps, type PlanItem } from './PlanApprovalCard'

afterEach(cleanup)

const created = new Date('2026-11-17T09:00:00Z')
const items: PlanItem[] = [
  { id: 'a', label: 'Otieno Hardware', detail: '0711 225 000', value: 'KES 18,900' },
  { id: 'b', label: 'Peter Kariuki', detail: '0722 410 000', value: 'KES 12,400' },
]

function setup(overrides: Partial<PlanApprovalCardProps> = {}) {
  const props: PlanApprovalCardProps = {
    title: 'Send 14 WhatsApp reminders',
    count: 14,
    scope: 'From Customers where Owes is more than KES 1,000. Total owed KES 86,400.',
    preview: 'Habari, this is a reminder.',
    onPreviewChange: vi.fn(),
    editing: false,
    onEditingChange: vi.fn(),
    listLabel: 'See the 14 customers',
    items,
    safety: 'Nothing is sent until you approve.',
    expiresAt: new Date(created.getTime() + PLAN_EXPIRY_MS),
    now: created,
    onApprove: vi.fn(),
    onCancel: vi.fn(),
    ...overrides,
  }
  render(<PlanApprovalCard {...props} />)
  return props
}

describe('PlanApprovalCard content', () => {
  it('is a section labelled by its title, with the count in the heading', () => {
    setup()
    const section = screen.getByRole('region', { name: 'Send 14 WhatsApp reminders' })
    expect(section.tagName).toBe('SECTION')
    expect(screen.getByRole('heading', { level: 3 }).textContent).toBe('Send 14 WhatsApp reminders')
  })

  it.each([
    { name: 'a draft shows the AI draft pill', props: {}, pill: true },
    { name: 'an edited draft drops the pill', props: { edited: true }, pill: false },
  ])('$name', ({ props, pill }) => {
    setup(props)
    expect(screen.queryByText('AI draft') !== null).toBe(pill)
  })

  it('shows scope, preview, the expandable list and the safety line', () => {
    setup()
    expect(screen.getByText('From Customers where Owes is more than KES 1,000. Total owed KES 86,400.')).toBeTruthy()
    expect(screen.getByText('Habari, this is a reminder.')).toBeTruthy()
    expect(screen.getByText('Nothing is sent until you approve.')).toBeTruthy()
    const summary = screen.getByText('See the 14 customers')
    expect(summary.tagName).toBe('SUMMARY')
    expect(summary.closest('details')).not.toBeNull()
    expect(screen.getByText('Otieno Hardware')).toBeTruthy()
    expect(screen.getByText('KES 12,400')).toBeTruthy()
  })
})

describe('PlanApprovalCard buttons', () => {
  it('lists Approve first, then Edit, then Cancel', () => {
    setup()
    const labels = screen.getAllByRole('button').map((button) => button.textContent)
    expect(labels).toEqual(['Approve and send 14', 'Edit message', 'Cancel'])
  })

  it('approve label repeats the count, or takes an override', () => {
    setup({ count: 3 })
    expect(screen.getByRole('button', { name: 'Approve and send 3' })).toBeTruthy()
    cleanup()
    setup({ approveLabel: 'Approve and send SMS' })
    expect(screen.getByRole('button', { name: 'Approve and send SMS' })).toBeTruthy()
  })

  it('approve, edit and cancel call their handlers', () => {
    const props = setup()
    fireEvent.click(screen.getByRole('button', { name: 'Approve and send 14' }))
    expect(props.onApprove).toHaveBeenCalledTimes(1)
    fireEvent.click(screen.getByRole('button', { name: 'Edit message' }))
    expect(props.onEditingChange).toHaveBeenCalledWith(true)
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }))
    expect(props.onCancel).toHaveBeenCalledTimes(1)
    expect(props.onApprove).toHaveBeenCalledTimes(1)
  })

  it('Escape never approves', () => {
    const props = setup()
    fireEvent.keyDown(screen.getByRole('region'), { key: 'Escape' })
    fireEvent.keyDown(screen.getByRole('button', { name: 'Approve and send 14' }), { key: 'Escape' })
    expect(props.onApprove).not.toHaveBeenCalled()
  })
})

describe('PlanApprovalCard editing', () => {
  it('shows the draft as a read-only quote until editing', () => {
    setup({ editing: false })
    expect(screen.queryByRole('textbox')).toBeNull()
    expect(screen.getByRole('button', { name: 'Edit message' })).toBeTruthy()
  })

  it('opens the draft inline with its text, and reports typed changes', () => {
    const props = setup({ editing: true })
    const box = screen.getByRole('textbox', { name: 'Message' }) as HTMLTextAreaElement
    expect(box.value).toBe('Habari, this is a reminder.')
    fireEvent.change(box, { target: { value: 'Habari, pay today.' } })
    expect(props.onPreviewChange).toHaveBeenCalledWith('Habari, pay today.')
    expect(screen.getByRole('button', { name: 'Done editing' })).toBeTruthy()
  })
})

describe('PlanApprovalCard expiry', () => {
  it.each([
    { name: 'before the 24 h mark it shows the expiry and can approve', offsetMs: 0, expired: false },
    { name: 'just before the mark it still can approve', offsetMs: PLAN_EXPIRY_MS - 1000, expired: false },
    { name: 'at the mark it has expired and cannot approve', offsetMs: PLAN_EXPIRY_MS, expired: true },
    { name: 'after the mark it has expired', offsetMs: PLAN_EXPIRY_MS + 3600_000, expired: true },
  ])('$name', ({ offsetMs, expired }) => {
    const props = setup({ now: new Date(created.getTime() + offsetMs) })
    const approve = screen.getByRole('button', { name: 'Approve and send 14' }) as HTMLButtonElement
    expect(approve.disabled).toBe(expired)
    expect(screen.queryByText(/^Expires /) !== null).toBe(!expired)
    expect(screen.queryByText(/expired before it was approved/) !== null).toBe(expired)
    if (expired) {
      fireEvent.click(approve)
      expect(props.onApprove).not.toHaveBeenCalled()
    }
  })

  it('the expiry is 24 hours', () => {
    expect(PLAN_EXPIRY_MS).toBe(86_400_000)
  })
})
