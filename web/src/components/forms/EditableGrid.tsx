import { useCallback, useRef } from 'react'
import type { ClipboardEvent, KeyboardEvent, ReactNode } from 'react'
import type { Field } from '@/types/undakit'
import { nextPos } from './grid-nav'
import type { GridKey } from './grid-nav'
import { planPaste } from './grid-paste'

export type GridRow = Record<string, string>

interface EditableGridProps {
  columns: (Pick<Field, 'fieldname' | 'label' | 'fieldtype' | 'read_only'> & { reqd?: boolean })[]
  rows: GridRow[]
  onChange: (row: number, fieldname: string, value: string) => void
  onAddRow: () => void
  label: string
  /** Custom cell (Link, Currency, Attach...). Return null for the default input. */
  renderCell?: (row: number, column: EditableGridProps['columns'][number]) => ReactNode
  onRemove?: (row: number) => void
  rowErrors?: (row: number) => Record<string, string | undefined>
  /** Column focused in a row created by Tab/Enter (e.g. quantity from the layout hint). */
  defaultFocusColumn?: number
}

const INPUT_TYPE: Record<string, string> = { Int: 'number', Float: 'number', Currency: 'number', Date: 'date' }
const NUMERIC = new Set(['Int', 'Float', 'Currency', 'Percent'])

export function EditableGrid({ columns, rows, onChange, onAddRow, label, renderCell, onRemove, rowErrors, defaultFocusColumn = 0 }: EditableGridProps) {
  const root = useRef<HTMLDivElement>(null)

  const custom = (row: number, c: EditableGridProps['columns'][number]) => renderCell?.(row, c) ?? null

  const focusCell = useCallback((row: number, col: number) => {
    root.current?.querySelector<HTMLElement>(`[data-cell="${row}:${col}"]`)?.focus()
  }, [])

  const onKeyDown = (e: KeyboardEvent<HTMLElement>, row: number, col: number) => {
    const key: GridKey | null = e.key === 'Tab' ? (e.shiftKey ? 'ShiftTab' : 'Tab') : ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Enter'].includes(e.key) ? (e.key as GridKey) : null
    if (!key) return
    const horizontal = key === 'ArrowLeft' || key === 'ArrowRight'
    const el = e.currentTarget as HTMLInputElement
    // Let the caret move inside text before leaving the cell horizontally.
    if (horizontal && el.type === 'text' && el.selectionStart != null) {
      const atEdge = key === 'ArrowLeft' ? el.selectionStart === 0 : el.selectionEnd === el.value.length
      if (!atEdge) return
    }
    const n = nextPos({ row, col }, key, rows.length, columns.length)
    if (key === 'ShiftTab' && row === 0 && col === 0) return
    e.preventDefault()
    if (n.addRow) {
      onAddRow()
      requestAnimationFrame(() => focusCell(n.row, key === 'Tab' ? defaultFocusColumn : n.col))
    } else focusCell(n.row, n.col)
  }

  const FOCUSABLE = 'input,select,textarea,button,[tabindex]:not([tabindex="-1"])'
  /** Custom (FieldRenderer) cells: the wrapper is the grid stop; Enter/typing enters, Escape returns. */
  const onCustomKeyDown = (e: KeyboardEvent<HTMLElement>, row: number, col: number) => {
    const wrapper = e.currentTarget
    if (e.target === wrapper) {
      const enters = e.key === 'Enter' || (e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey)
      if (enters) wrapper.querySelector<HTMLElement>(FOCUSABLE)?.focus()
      else onKeyDown(e, row, col)
      if (e.key === 'Enter') e.preventDefault()
      return
    }
    if (e.defaultPrevented) return // widget (autocomplete) consumed it
    if (e.key === 'Escape') {
      e.preventDefault()
      wrapper.focus()
    } else if (e.key === 'Tab') onKeyDown(e, row, col)
  }

  const onPaste = (e: ClipboardEvent<HTMLInputElement>, row: number, col: number) => {
    const text = e.clipboardData.getData('text')
    if (!text.includes('\t') && !text.includes('\n')) return // single value: native paste
    e.preventDefault()
    const { changes, lastRow } = planPaste(text, columns, row, col)
    for (let i = rows.length; i <= lastRow; i++) onAddRow()
    changes.forEach((c) => onChange(c.row, c.fieldname, c.value))
  }

  return (
    <div ref={root} role="grid" aria-label={label} aria-rowcount={rows.length + 1} className="relative max-h-[min(60vh,32rem)] w-full overflow-auto text-sm">
      <div role="row" className="sticky top-0 z-10 flex border-b bg-muted">
        {columns.map((c) => (
          <div key={c.fieldname} role="columnheader" className={`min-w-28 flex-1 px-2 py-2 text-xs font-medium text-foreground ${NUMERIC.has(c.fieldtype) ? 'text-right' : 'text-left'}`}>
            <span className={`flex min-w-0 items-center gap-0.5 ${NUMERIC.has(c.fieldtype) ? 'justify-end' : ''}`}>
              <span className="truncate" title={c.label}>{c.label}</span>
              {c.reqd && <>{' '}<span className="font-normal text-muted-foreground">(required)</span></>}
            </span>
          </div>
        ))}
        {onRemove && <div aria-hidden="true" className="w-8 touch:w-12 shrink-0" />}
      </div>
      {rows.map((r, ri) => (
        <div role="row" key={ri} aria-rowindex={ri + 2} className="flex border-b">
          {columns.map((c, ci) => (
            <div role="gridcell" key={c.fieldname} className="min-w-28 flex-1" data-fieldname={c.fieldname}>
              {custom(ri, c) ? (
                <div
                  data-cell={`${ri}:${ci}`}
                  tabIndex={0}
                  aria-label={`${c.label}, row ${ri + 1}`}
                  onKeyDown={(e) => onCustomKeyDown(e, ri, ci)}
                  className="outline-none focus:ring-2 focus:ring-ring"
                >
                  {custom(ri, c)}
                </div>
              ) : (
                <input
                  data-cell={`${ri}:${ci}`}
                  aria-label={`${c.label}, row ${ri + 1}`}
                  aria-invalid={!!rowErrors?.(ri)[c.fieldname]}
                  type={INPUT_TYPE[c.fieldtype] ?? 'text'}
                  readOnly={!!c.read_only}
                  value={r[c.fieldname] ?? ''}
                  onChange={(e) => onChange(ri, c.fieldname, e.target.value)}
                  onKeyDown={(e) => onKeyDown(e, ri, ci)}
                  onPaste={(e) => onPaste(e, ri, ci)}
                  className={`min-h-9 touch:min-h-12 w-full bg-transparent px-2 py-1 outline-none focus:ring-2 focus:ring-ring ${NUMERIC.has(c.fieldtype) ? 'text-right tabular-nums' : ''} ${rowErrors?.(ri)[c.fieldname] ? 'ring-1 ring-destructive' : ''}`}
                />
              )}
              {rowErrors?.(ri)[c.fieldname] && <p className="px-2 text-xs text-destructive">{rowErrors(ri)[c.fieldname]}</p>}
            </div>
          ))}
          {onRemove && (
            <button type="button" aria-label={`Remove row ${ri + 1}`} onClick={() => onRemove(ri)} className="w-8 shrink-0 touch:w-12 touch:min-h-12 text-muted-foreground hover:text-destructive">
              ×
            </button>
          )}
        </div>
      ))}
    </div>
  )
}
