import React from 'react'
import { Checkbox } from '@/components/ui/checkbox'
import type { Field } from '@/types/undakit'
import { Button } from './StudioPrimitives'
import { RecordInlineEditor } from './RecordInlineEditor'

const NUMERIC_TYPES = ['Currency', 'Int', 'Float', 'Percent']

export interface RecordEditingCell {
  row: Record<string, unknown>
  field: string
  value: string
  version: string
}

export interface RecordTableRowActions {
  openRecord: (name: string) => void
  toggleSelection: (name: string, checked: boolean) => void
  focusRow: (index: number) => void
  selectCell: (rowName: string, field: string) => void
  beginEdit: (row: Record<string, unknown>, field: string, initialCharacter?: string) => void
  moveCell: (rowName: string, field: string, key: string) => void
  undoSave: () => void
  changeEdit: (value: string) => void
  saveEdit: (chosen?: string) => void
  cancelEdit: (editKey?: string) => void
  blurEdit: (editKey: string) => void
}

export interface RecordTableRowProps {
  row: Record<string, unknown>
  index: number
  columns: readonly string[]
  fieldByName: ReadonlyMap<string, Field>
  labelOf: (column: string) => string
  titleField: string
  rowLabel: string
  selected: boolean
  open: boolean
  editing: RecordEditingCell | null
  selectedCell: { rowName: string; field: string } | null
  inlineError: { rowName: string; field: string; message: string } | null
  inlineSaving: boolean
  currency: string
  precisionOf: (field: Field) => number
  cellContent: (row: Record<string, unknown>, column: string) => React.ReactNode
  canInlineEdit: (column: string) => boolean
  // The column Edit starts inline editing in: the first column the person can edit in place.
  editColumn?: string
  actions: RecordTableRowActions
}

// One record row of the table: selection checkbox, then a cell per visible column.
export function RecordTableRow(props: RecordTableRowProps) {
  const { row, index, columns, fieldByName, rowLabel, selected, open, editColumn, actions } = props
  const rowName = String(row.name)
  return (
    <tr tabIndex={0} data-record-row={index} aria-label={`Open ${rowLabel}`}
      className={`group/row h-[var(--ws-row-h)] cursor-default border-b border-ws-line-faint outline-none ${selected ? 'bg-ws-sel' : open ? 'bg-ws-focus-row' : 'hover:bg-ws-focus-row'}`}
      onClick={() => actions.openRecord(rowName)}
      onFocus={() => actions.focusRow(index)}
      onKeyDown={(event) => {
        // Only keys pressed on the row itself: a focused checkbox keeps its own Space.
        if (event.target !== event.currentTarget) return
        if (event.key === 'Enter') { event.preventDefault(); actions.openRecord(rowName) }
        if (event.key === ' ' || event.key === 'x') { event.preventDefault(); actions.toggleSelection(rowName, !selected) }
      }}>
      <td className="w-16 pl-3 pr-0" onClick={(event) => event.stopPropagation()}>
        <Checkbox
          className="align-middle"
          aria-label={`Select ${rowLabel}`}
          checked={selected}
          onChange={(event) => actions.toggleSelection(rowName, event.target.checked)}
          size="md"
        />
      </td>
      {columns.map((col) => (
        <RecordTableCell key={col} {...props} rowName={rowName} column={col} field={fieldByName.get(col)} />
      ))}
      <td className="w-[132px] pr-3 text-right" onClick={(event) => event.stopPropagation()}>
        {/* Reserved width; the actions fade in on hover or focus, and never show on touch screens (there the record opens on tap). */}
        <span data-mi-acts className="inline-flex gap-1 opacity-0 transition-opacity duration-[120ms] ease-out group-hover/row:opacity-100 group-focus-within/row:opacity-100 motion-reduce:transition-none touch:hidden">
          <Button type="button" size="sm" variant="ghost" onClick={() => actions.openRecord(rowName)}>Open</Button>
          {editColumn && <Button type="button" size="sm" variant="ghost" onClick={() => actions.beginEdit(row, editColumn)}>Edit</Button>}
        </span>
      </td>
    </tr>
  )
}

interface RecordTableCellProps extends RecordTableRowProps {
  rowName: string
  column: string
  field: Field | undefined
}

// One cell: the value, a click or key target that starts inline edit, or the editor while it is being edited.
function RecordTableCell(props: RecordTableCellProps) {
  const { row, column: col, field, rowName, titleField, labelOf, editing, selectedCell, inlineError, inlineSaving, currency, precisionOf, cellContent, canInlineEdit, actions } = props
  const currentEdit = editing && editing.row.name === row.name && editing.field === col ? editing : null
  const numeric = NUMERIC_TYPES.includes(field?.fieldtype || '')
  const editKey = `${rowName}:${col}`
  const errorHere = inlineError?.rowName === rowName && inlineError.field === col
  return (
    <td className={`relative max-w-[260px] px-[var(--ws-cell-px)] ${numeric ? 'text-right' : 'text-left'} ${currentEdit ? 'z-[1] outline outline-2 -outline-offset-2 outline-primary' : ''}`}>
      {currentEdit && field
        ? <RecordInlineEditor
          field={field}
          value={currentEdit.value}
          ariaLabel={`Edit ${field.label || col} for ${String(row[titleField] || row.name)}`}
          currency={currency}
          precisionOf={precisionOf}
          saving={inlineSaving}
          editKey={editKey}
          onChange={actions.changeEdit}
          onSave={actions.saveEdit}
          onBlur={actions.blurEdit}
          onCancel={actions.cancelEdit}
        />
        : canInlineEdit(col) && field
          ? <CellButton row={row} column={col} field={field} label={labelOf(col)} isSelected={selectedCell?.rowName === rowName && selectedCell.field === col} titleField={titleField} actions={actions}>{cellContent(row, col)}</CellButton>
          : col === titleField ? <span className="font-semibold">{cellContent(row, col)}</span> : cellContent(row, col)}
      {errorHere && <span role="alert" className="absolute left-2 top-full z-[5] mt-1 whitespace-nowrap rounded-md bg-ws-red px-2 py-1 text-xs font-semibold text-ws-paper">{inlineError.message}</span>}
    </td>
  )
}

interface CellButtonProps {
  row: Record<string, unknown>
  column: string
  field: Field
  label: string
  isSelected: boolean
  titleField: string
  actions: RecordTableRowActions
  children: React.ReactNode
}

// The grid cell that can be edited: arrows move, Enter/F2/typing start the edit, Ctrl+Z undoes the last save.
function CellButton({ row, column: col, field, label, isSelected, titleField, actions, children }: CellButtonProps) {
  const rowName = String(row.name)
  const numeric = NUMERIC_TYPES.includes(field.fieldtype)
  return (
    <button type="button" data-grid-cell="true" data-row-name={rowName} data-field-name={col} className={`select-none -mx-3 -my-2.5 flex min-h-10 touch:min-h-12 w-[calc(100%+1.5rem)] items-center px-3 py-2.5 ${numeric ? 'justify-end text-right tabular-nums' : 'justify-start text-left'} ${isSelected ? 'relative z-[1] outline outline-2 -outline-offset-2 outline-primary' : 'hover:bg-muted/40 focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primary'}`} aria-label={`${label}: ${String(row[col] ?? 'empty')}`} aria-selected={isSelected}
      onFocus={() => actions.selectCell(rowName, col)}
      onClick={(event) => { event.stopPropagation(); actions.selectCell(rowName, col) }}
      onMouseDown={(event) => { if (event.detail > 1) event.preventDefault() }}
      onDoubleClick={(event) => { event.stopPropagation(); window.getSelection()?.removeAllRanges(); actions.beginEdit(row, col) }}
      onKeyDown={(event) => {
        event.stopPropagation()
        if (event.shiftKey && event.key === ' ') { event.preventDefault(); actions.openRecord(rowName); return }
        if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'z') { event.preventDefault(); actions.undoSave(); return }
        if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(event.key)) { event.preventDefault(); actions.moveCell(rowName, col, event.key); return }
        if (event.key === 'Enter' || event.key === 'F2') { event.preventDefault(); actions.beginEdit(row, col); return }
        if (event.key.length === 1 && !event.ctrlKey && !event.metaKey && !event.altKey) { event.preventDefault(); actions.beginEdit(row, col, event.key) }
      }}>
      <span className={`min-w-0 truncate ${col === titleField ? 'font-semibold' : ''}`}>{children}</span>
    </button>
  )
}
