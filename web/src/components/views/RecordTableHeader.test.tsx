// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { RecordTableHeader, type RecordTableHeaderProps } from './RecordTableHeader'
import type { Field } from '@/types/undakit'

afterEach(() => cleanup())

const fields = new Map<string, Field>([
  ['owes', { fieldname: 'owes', fieldtype: 'Currency', label: 'Owes' } as Field],
  ['name', { fieldname: 'name', fieldtype: 'Data', label: 'Name' } as Field],
])

function renderHeader(overrides: Partial<RecordTableHeaderProps> = {}) {
  const props: RecordTableHeaderProps = {
    columns: ['name', 'owes'],
    fieldByName: fields,
    labelOf: (column) => fields.get(column)?.label || column,
    headerId: (column) => `h-${column}`,
    sortLevels: [{ key: 'owes', dir: 'desc' }],
    allSelected: false,
    someSelected: false,
    onSelectAll: vi.fn(),
    onSort: vi.fn(),
    ...overrides,
  }
  render(<table><RecordTableHeader {...props} /></table>)
  return props
}

describe('RecordTableHeader sorting keys', () => {
  it.each([
    ['Enter sorts by the column', { key: 'Enter', shiftKey: false }, 'name', false],
    ['Shift+Enter adds a level', { key: 'Enter', shiftKey: true }, 'name', true],
  ])('%s', (_, init, column, additive) => {
    const props = renderHeader()
    const sortControl = screen.getByRole('columnheader', { name: /Name/ }).querySelector('[tabindex="0"]') as HTMLElement
    fireEvent.keyDown(sortControl, init)
    expect(props.onSort).toHaveBeenCalledWith(column, additive)
  })

  it('marks the sorted column with aria-sort and its direction arrow', () => {
    renderHeader()
    expect(screen.getByRole('columnheader', { name: /Owes/ }).getAttribute('aria-sort')).toBe('descending')
    expect(screen.getByRole('columnheader', { name: /Name/ }).getAttribute('aria-sort')).toBeNull()
  })

  it('selects every row on the page from the select-all box', () => {
    const props = renderHeader()
    fireEvent.click(screen.getByRole('checkbox', { name: 'Select all rows on this page' }))
    expect(props.onSelectAll).toHaveBeenCalledWith(true)
  })
})
