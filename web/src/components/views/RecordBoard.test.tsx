// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import type { Field, Workflow } from '@/types/undakit'
import type * as StatusActions from '@/lib/api/status-actions'

const mocks = vi.hoisted(() => ({
  moveRecordStatus: vi.fn(),
  toastShow: vi.fn(),
}))

vi.mock('@/lib/api/status-actions', async (importOriginal) => ({ ...(await importOriginal<typeof StatusActions>()), moveRecordStatus: mocks.moveRecordStatus }))
vi.mock('@/components/ui/toast', () => ({ toast: { show: mocks.toastShow } }))

import { RecordBoard, type RecordBoardProps } from './RecordBoard'

const workflow: Workflow = {
  state_field: 'status',
  states: [
    { state: 'Draft', doc_status: 0, allow_edit: 'all', style: 'default' },
    { state: 'Submitted', doc_status: 1, allow_edit: 'all', style: 'info' },
    { state: 'Paid', doc_status: 1, allow_edit: 'all', style: 'success' },
    { state: 'Cancelled', doc_status: 2, allow_edit: 'all', style: 'danger' },
  ],
  transitions: [
    { action: 'Submit', from: 'Draft', to: 'Submitted', allowed: 'all' },
    { action: 'Pay', from: 'Submitted', to: 'Paid', allowed: 'all' },
    { action: 'Cancel', from: 'Submitted', to: 'Cancelled', allowed: 'Manager' },
  ],
}

const fields = [
  { fieldname: 'status', fieldtype: 'Select', label: 'Status' },
  { fieldname: 'customer', fieldtype: 'Link', label: 'Customer' },
  { fieldname: 'total', fieldtype: 'Currency', label: 'Total' },
  { fieldname: 'owner_user', fieldtype: 'User', label: 'Owner' },
] as Field[]

const rows = [
  { name: 'S-1', status: 'Draft', customer: 'Grace', total: 730, owner_user: 'amina@example.com', _version: '1' },
  { name: 'S-2', status: 'Submitted', customer: 'Brian', total: 850, owner_user: '', _version: '4' },
  { name: 'S-3', status: 'Submitted', customer: 'Halima', total: 980, owner_user: '', _version: '2' },
  { name: 'S-4', status: 'Paid', customer: 'Grace', total: 5200, owner_user: '', _version: '7' },
]

function renderBoard(overrides: Partial<RecordBoardProps> = {}) {
  const props: RecordBoardProps = {
    doctype: 'Sales',
    workflow,
    fields,
    rows,
    titleOf: (row) => String(row.name),
    facts: ['customer', 'owner_user'],
    amountField: 'total',
    displayValue: (row, column) => String(row[column] ?? '—'),
    canEdit: true,
    roles: ['Clerk'],
    onOpen: vi.fn(),
    onChanged: vi.fn(),
    ...overrides,
  }
  render(<RecordBoard {...props} />)
  return props
}

const column = (label: string) => screen.getByRole('region', { name: new RegExp(`^${label}, `) })
const card = (name: string) => screen.getByRole('group', { name: new RegExp(`^${name},`) })
const dataTransfer = () => ({ setData: vi.fn(), effectAllowed: 'move', dropEffect: 'move' })

beforeEach(() => {
  mocks.moveRecordStatus.mockReset().mockResolvedValue({ name: 'S-1', _version: '9' })
  mocks.toastShow.mockReset()
})
afterEach(() => cleanup())

describe('RecordBoard layout', () => {
  it('frames the board under a title that names the records and their status field', () => {
    renderBoard()
    expect(screen.getByRole('heading', { name: 'Sales by status' })).toBeTruthy()
  })

  it('shows one column per workflow status in workflow order, with the count of each', () => {
    renderBoard()
    const headings = screen.getAllByRole('region').map((section) => section.getAttribute('aria-label'))
    expect(headings).toEqual(['Draft, 1 sales', 'Submitted, 2 sales', 'Paid, 1 sales', 'Cancelled, 0 sales'])
    expect(within(column('Cancelled')).getByText('Drop a record here')).toBeTruthy()
  })

  it('draws the title, two facts, the amount and the owner avatar on each card, with no status badge', () => {
    renderBoard()
    const first = card('S-1')
    expect(first.textContent).toContain('S-1')
    expect(first.textContent).toContain('730')
    expect(first.textContent).toContain('Grace')
    expect(first.textContent).toContain('amina@example.com')
    expect(first.textContent).not.toContain('Draft')
    expect(first.textContent).toContain('AC')
  })

  it('shows the count against the limit and says by how much a column is over it', () => {
    renderBoard({ limits: { Submitted: 1 } })
    expect(within(column('Submitted')).getByText('2 / 1')).toBeTruthy()
    expect(within(column('Submitted')).getByText('Over the limit of 1 by 1.').getAttribute('role')).toBe('status')
    expect(within(column('Draft')).queryByText(/Over the limit/)).toBeNull()
  })

  it('turns the over-limit marking off with the Column limits control', () => {
    renderBoard({ limits: { Submitted: 1 } })
    fireEvent.click(screen.getByRole('checkbox'))
    expect(screen.queryByText('Over the limit of 1 by 1.')).toBeNull()
    expect(within(column('Submitted')).getByText('2')).toBeTruthy()
  })

  it('offers a phone column switcher that names each column with its count', () => {
    renderBoard()
    const tabs = screen.getAllByRole('tab')
    expect(tabs.map((tab) => tab.textContent)).toEqual(['Draft1', 'Submitted2', 'Paid1', 'Cancelled0'])
  })

  it('shows no limit when the config has none, so no limit control either', () => {
    renderBoard()
    expect(screen.queryByText('Column limits')).toBeNull()
    expect(within(column('Submitted')).getByText('2')).toBeTruthy()
  })

  it('groups cards into swimlanes by a Link field and back again', () => {
    renderBoard()
    expect(screen.queryByText('Grace', { selector: 'strong' })).toBeNull()
    fireEvent.click(screen.getByRole('radio', { name: 'Customer' }))
    expect(screen.getAllByText('Grace', { selector: 'strong' })).toHaveLength(1)
    expect(screen.getByText('Brian', { selector: 'strong' })).toBeTruthy()
    fireEvent.click(screen.getByRole('radio', { name: 'None' }))
    expect(screen.queryByText('Brian', { selector: 'strong' })).toBeNull()
  })

  it('collapses a column to a strip that keeps its count and still accepts a drop', () => {
    renderBoard()
    fireEvent.click(screen.getByRole('button', { name: 'Collapse Paid' }))
    const expander = screen.getByRole('button', { name: 'Expand Paid' })
    expect(expander.getAttribute('aria-expanded')).toBe('false')
    expect(within(column('Paid')).queryByText('S-4')).toBeNull()
    expect(within(column('Paid')).getByText('1')).toBeTruthy()
    expect(within(column('Paid')).queryByText('Drop a record here')).toBeNull()
    fireEvent.click(expander)
    expect(screen.getByRole('button', { name: 'Collapse Paid' }).getAttribute('aria-expanded')).toBe('true')
  })
})

describe('RecordBoard card menu', () => {
  it('keeps its Move to button out of sight until the card is hovered or focused, and always shows on touch', () => {
    renderBoard()
    const button = within(card('S-1')).getByRole('button', { name: 'Move S-1 to…' })
    expect(button.className).toContain('opacity-0')
    expect(button.className).toContain('group-focus-within:opacity-100')
    expect(button.className).toContain('touch:opacity-100')
  })
})

describe('RecordBoard moves by drag', () => {
  it('lights an allowed column with an accent outline and calms a forbidden one with the reason', () => {
    renderBoard()
    fireEvent.dragStart(card('S-1'), { dataTransfer: dataTransfer() })
    expect(within(column('Submitted')).queryByText('Not from Draft')).toBeNull()
    expect(within(column('Paid')).getByText('Not from Draft')).toBeTruthy()
    fireEvent.dragOver(column('Submitted'), { dataTransfer: dataTransfer() })
    expect(column('Submitted').className).toContain('outline-ws-accent')
    expect(column('Paid').className).toContain('outline-transparent')
  })

  it('moves an allowed drop through its status action', async () => {
    const props = renderBoard()
    fireEvent.dragStart(card('S-1'), { dataTransfer: dataTransfer() })
    fireEvent.drop(column('Submitted'), { dataTransfer: dataTransfer() })
    await vi.waitFor(() => expect(mocks.moveRecordStatus).toHaveBeenCalledWith(expect.objectContaining({ doctype: 'Sales', name: 'S-1', from: 'Draft', to: 'Submitted' })))
    expect(props.onChanged).toHaveBeenCalled()
    expect(mocks.toastShow).toHaveBeenCalledWith(expect.objectContaining({ message: 'S-1 moved to Submitted.' }))
  })

  it('refuses a forbidden drop without saving anything', () => {
    renderBoard()
    fireEvent.dragStart(card('S-1'), { dataTransfer: dataTransfer() })
    fireEvent.drop(column('Paid'), { dataTransfer: dataTransfer() })
    expect(mocks.moveRecordStatus).not.toHaveBeenCalled()
  })

  it('offers no Undo when no action leads back to the status the card left', async () => {
    renderBoard()
    fireEvent.dragStart(card('S-1'), { dataTransfer: dataTransfer() })
    fireEvent.drop(column('Submitted'), { dataTransfer: dataTransfer() })
    await vi.waitFor(() => expect(mocks.toastShow).toHaveBeenCalled())
    expect((mocks.toastShow.mock.calls[0][0] as { undo?: () => void }).undo).toBeUndefined()
  })

  it('shows no drag handle to a viewer who cannot edit', () => {
    renderBoard({ canEdit: false })
    expect(card('S-1').getAttribute('draggable')).toBe('false')
  })
})

describe('RecordBoard moves by keyboard and menu', () => {
  it('picks up with Space, moves between allowed columns, and drops with Enter', async () => {
    renderBoard()
    const first = card('S-1')
    first.focus()
    fireEvent.keyDown(first, { key: ' ' })
    expect(screen.getByText(/S-1 picked up in Draft/, { selector: '[aria-live]' })).toBeTruthy()
    fireEvent.keyDown(first, { key: 'ArrowRight' })
    expect(screen.getByText('Submitted. Enter drops.', { selector: '[aria-live]' })).toBeTruthy()
    fireEvent.keyDown(first, { key: 'ArrowRight' })
    expect(screen.getByText('Not from Draft. Move to Submitted instead.', { selector: '[aria-live]' })).toBeTruthy()
    expect(mocks.moveRecordStatus).not.toHaveBeenCalled()
    fireEvent.keyDown(first, { key: 'ArrowLeft' })
    fireEvent.keyDown(first, { key: 'Enter' })
    await vi.waitFor(() => expect(mocks.moveRecordStatus).toHaveBeenCalledWith(expect.objectContaining({ doctype: 'Sales', name: 'S-1', from: 'Draft', to: 'Submitted' })))
  })

  it('cancels a pick with Escape and leaves the record where it was', () => {
    renderBoard()
    const first = card('S-1')
    fireEvent.keyDown(first, { key: ' ' })
    fireEvent.keyDown(first, { key: 'ArrowRight' })
    fireEvent.keyDown(first, { key: 'Escape' })
    expect(screen.getByText('Move cancelled.', { selector: '[aria-live]' })).toBeTruthy()
    fireEvent.keyDown(first, { key: 'Enter' })
    expect(mocks.moveRecordStatus).not.toHaveBeenCalled()
  })

  it('lists only the allowed statuses in the Move to menu', () => {
    renderBoard()
    fireEvent.click(screen.getByRole('button', { name: 'Move S-2 to…' }))
    const items = screen.getAllByRole('menuitem').map((item) => item.textContent)
    expect(items).toEqual(['Paid', 'Open record'])
  })

  it('moves a card from the Move to menu', async () => {
    renderBoard({ roles: ['Clerk'] })
    fireEvent.click(screen.getByRole('button', { name: 'Move S-2 to…' }))
    fireEvent.click(screen.getByRole('menuitem', { name: 'Paid' }))
    await vi.waitFor(() => expect(mocks.moveRecordStatus).toHaveBeenCalledWith(expect.objectContaining({ doctype: 'Sales', name: 'S-2', from: 'Submitted', to: 'Paid' })))
  })

  it('opens the record from the card and from the menu', () => {
    const { onOpen } = renderBoard()
    fireEvent.click(card('S-3'))
    expect(onOpen).toHaveBeenCalledWith('S-3')
    fireEvent.click(screen.getByRole('button', { name: 'Move S-3 to…' }))
    fireEvent.click(screen.getByRole('menuitem', { name: 'Open record' }))
    expect(onOpen).toHaveBeenCalledTimes(2)
  })
})
