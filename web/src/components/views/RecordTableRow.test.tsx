// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { RecordTableRow, type RecordTableRowActions, type RecordTableRowProps } from './RecordTableRow'
import type { Field } from '@/types/undakit'

afterEach(() => cleanup())

const fieldByName = new Map<string, Field>([
  ['name', { fieldname: 'name', fieldtype: 'Data', label: 'Name' } as Field],
  ['owes', { fieldname: 'owes', fieldtype: 'Currency', label: 'Owes' } as Field],
])

function renderRow(overrides: Partial<RecordTableRowProps> = {}) {
  const actions: RecordTableRowActions = {
    openRecord: vi.fn(), toggleSelection: vi.fn(), focusRow: vi.fn(), selectCell: vi.fn(), beginEdit: vi.fn(),
    moveCell: vi.fn(), undoSave: vi.fn(), changeEdit: vi.fn(), saveEdit: vi.fn(), cancelEdit: vi.fn(), blurEdit: vi.fn(),
  }
  const props: RecordTableRowProps = {
    row: { name: 'S-0429', owes: 1200, status: 'Open' },
    index: 0,
    columns: ['name', 'owes'],
    fieldByName,
    labelOf: (column) => fieldByName.get(column)?.label || column,
    titleField: 'name',
    rowLabel: 'S-0429',
    selected: false,
    open: false,
    editing: null,
    selectedCell: null,
    inlineError: null,
    inlineSaving: false,
    currency: 'KES',
    precisionOf: () => 2,
    cellContent: (row, column) => String(row[column]),
    canInlineEdit: (column) => column === 'owes',
    editColumn: 'owes',
    actions,
    ...overrides,
  }
  render(<table><tbody><RecordTableRow {...props} /></tbody></table>)
  return actions
}

describe('RecordTableRow keys', () => {
  it.each([
    ['Enter opens the record', 'Enter', 'openRecord', ['S-0429']],
    ['Space toggles selection', ' ', 'toggleSelection', ['S-0429', true]],
    ['x toggles selection', 'x', 'toggleSelection', ['S-0429', true]],
  ])('%s', (_, key, action, args) => {
    const actions = renderRow()
    fireEvent.keyDown(screen.getByRole('row'), { key })
    expect(actions[action as 'openRecord']).toHaveBeenCalledWith(...(args as [string]))
  })
})

describe('RecordTableRow actions', () => {
  it('keeps Open and Edit in the row, hidden on touch and faded in on hover or focus', () => {
    const actions = renderRow()
    const acts = document.querySelector('[data-mi-acts]') as HTMLElement
    expect(acts.className).toContain('opacity-0')
    expect(acts.className).toContain('group-hover/row:opacity-100')
    expect(acts.className).toContain('group-focus-within/row:opacity-100')
    expect(acts.className).toContain('touch:hidden')
    fireEvent.click(screen.getByRole('button', { name: 'Open' }))
    expect(actions.openRecord).toHaveBeenCalledWith('S-0429')
    fireEvent.click(screen.getByRole('button', { name: 'Edit' }))
    expect(actions.beginEdit).toHaveBeenCalledWith(expect.objectContaining({ name: 'S-0429' }), 'owes')
  })

  it('hides Edit when no column can be edited in place', () => {
    renderRow({ editColumn: undefined })
    expect(screen.queryByRole('button', { name: 'Edit' })).toBeNull()
  })
})
