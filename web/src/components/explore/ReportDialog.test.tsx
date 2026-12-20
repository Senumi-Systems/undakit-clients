// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { ReportVisibility } from '@/lib/api/explore'
import { ReportDialog, type ReportDialogProps } from './ReportDialog'

afterEach(() => { cleanup() })

function renderDialog(props: Partial<ReportDialogProps> = {}) {
  const onSubmit = vi.fn()
  const onClose = vi.fn()
  render(
    <ReportDialog
      mode="save"
      initialName="Expenses by category"
      initialVisibility="shop"
      recordTitle="Expenses"
      canShare
      takenName={null}
      busy={false}
      onClose={onClose}
      onSubmit={onSubmit}
      {...props}
    />,
  )
  return { onSubmit, onClose }
}

describe('ReportDialog: name', () => {
  it('refuses an empty name in words and does not submit', () => {
    const { onSubmit } = renderDialog()
    fireEvent.change(screen.getByLabelText('Name'), { target: { value: '   ' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save report' }))
    expect(screen.getByRole('alert').textContent).toBe('Give the report a name.')
    expect(onSubmit).not.toHaveBeenCalled()
  })

  it('shows the name another report has, once the Engine refused it', () => {
    renderDialog({ takenName: 'Expenses by category' })
    expect(screen.getByRole('alert').textContent).toBe('There’s already a report called “Expenses by category”. Pick another name.')
    expect(screen.getByLabelText('Name').getAttribute('aria-invalid')).toBe('true')
  })

  it('sends the trimmed name and the chosen visibility', () => {
    const { onSubmit } = renderDialog()
    fireEvent.change(screen.getByLabelText('Name'), { target: { value: '  Rent by month  ' } })
    fireEvent.click(screen.getByRole('radio', { name: /Only me/ }))
    fireEvent.click(screen.getByRole('button', { name: 'Save report' }))
    expect(onSubmit).toHaveBeenCalledWith({ name: 'Rent by month', visibility: 'private' })
  })

  it('submits on Enter in the name field', () => {
    const { onSubmit } = renderDialog()
    fireEvent.keyDown(screen.getByLabelText('Name'), { key: 'Enter' })
    expect(onSubmit).toHaveBeenCalledWith({ name: 'Expenses by category', visibility: 'shop' })
  })
})

describe('ReportDialog: who can see it', () => {
  it.each([
    ['the administrator sees the shop choice and Only me', true, ['Everyone who can see Expenses', 'Only me']],
    ['anyone else sees Only me alone', false, ['Only me']],
  ])('%s', (_, canShare, labels) => {
    renderDialog({ canShare, initialVisibility: canShare ? 'shop' : 'private' })
    const radios = screen.getAllByRole('radio')
    expect(radios.map((radio) => radio.getAttribute('aria-label') ?? radio.parentElement?.textContent ?? '')).toHaveLength(labels.length)
    for (const label of labels) expect(screen.getByText(label)).toBeTruthy()
  })

  it('the shop choice says who sees it in the picker, not who may save it', () => {
    renderDialog({ canShare: true, initialVisibility: 'shop' })
    expect(screen.getByText('Shows in the report picker for everyone who can see Expenses')).toBeTruthy()
    expect(screen.queryByText(/Owners, managers/)).toBeNull()
  })

  it('rename shows the name only', () => {
    renderDialog({ mode: 'rename', initialName: 'Stock moves' })
    expect(screen.queryByRole('radio')).toBeNull()
    expect(screen.getByRole('button', { name: 'Rename' })).toBeTruthy()
  })
})

describe('ReportDialog: delete', () => {
  it.each<[string, ReportVisibility, string]>([
    ['a private report says nobody else loses it', 'private', 'Only you can see this report, so nobody else loses it. This can’t be undone.'],
    ['a shop report says who loses it', 'shop', 'Everyone who can see Expenses loses it. This can’t be undone.'],
  ])('%s', (_, visibility, text) => {
    const { onSubmit } = renderDialog({ mode: 'delete', initialVisibility: visibility })
    expect(screen.getByText(text)).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Delete report' }))
    expect(onSubmit).toHaveBeenCalledWith({ name: 'Expenses by category', visibility })
  })
})
