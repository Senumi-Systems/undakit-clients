import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { EditableGrid } from './EditableGrid'
import { nextPos } from './grid-nav'

describe('nextPos', () => {
  it.each([
    [{ row: 0, col: 0 }, 'ArrowDown', { row: 1, col: 0, addRow: false }],
    [{ row: 0, col: 0 }, 'ArrowUp', { row: 0, col: 0, addRow: false }],
    [{ row: 0, col: 1 }, 'ArrowRight', { row: 0, col: 1, addRow: false }],
    [{ row: 0, col: 1 }, 'Tab', { row: 1, col: 0, addRow: false }],
    [{ row: 1, col: 0 }, 'ShiftTab', { row: 0, col: 1, addRow: false }],
    [{ row: 0, col: 0 }, 'Enter', { row: 1, col: 0, addRow: false }],
    [{ row: 1, col: 1 }, 'Enter', { row: 2, col: 1, addRow: true }],
    [{ row: 1, col: 1 }, 'Tab', { row: 2, col: 0, addRow: true }],
  ] as const)('%j + %s', (pos, key, want) => {
    expect(nextPos(pos, key, 2, 2)).toEqual(want)
  })
})

describe('EditableGrid', () => {
  it('renders grid roles driven by column metadata', () => {
    const html = renderToStaticMarkup(
      <EditableGrid
        label="Lines"
        columns={[
          { fieldname: 'a', label: 'A', fieldtype: 'Data', read_only: false },
          { fieldname: 'n', label: 'N', fieldtype: 'Int', read_only: true },
        ]}
        rows={[{ a: 'x', n: '2' }]}
        onChange={() => {}}
        onAddRow={() => {}}
      />,
    )
    expect(html).toContain('role="grid"')
    expect(html).toContain('role="columnheader"')
    expect(html).toContain('type="number"')
    expect(html).toContain('readOnly')
    expect(html).toContain('aria-label="A, row 1"')
  })
})

describe('EditableGrid custom cells', () => {
  it('uses renderCell, shows errors and remove buttons', () => {
    const html = renderToStaticMarkup(
      <EditableGrid
        label="Lines"
        columns={[
          { fieldname: 'a', label: 'A', fieldtype: 'Data', read_only: false },
          { fieldname: 'l', label: 'L', fieldtype: 'Link', read_only: false },
        ]}
        rows={[{ a: '', l: '' }]}
        onChange={() => {}}
        onAddRow={() => {}}
        onRemove={() => {}}
        rowErrors={() => ({ a: 'Required' })}
        renderCell={(_, c) => (c.fieldtype === 'Link' ? <span>LINKCELL</span> : null)}
      />,
    )
    expect(html).toContain('LINKCELL')
    expect(html).toContain('Required')
    expect(html).toContain('Remove row 1')
  })
})

describe('EditableGrid custom cells', () => {
  const cols = [{ fieldname: 'i', label: 'Item', fieldtype: 'Link' as const, read_only: false }]
  it('makes custom cells focusable grid stops', () => {
    const html = renderToStaticMarkup(
      <EditableGrid label="L" columns={cols} rows={[{ i: '' }]} onChange={() => {}} onAddRow={() => {}} renderCell={() => <input id="inner" />} />,
    )
    expect(html).toContain('data-cell="0:0"')
    expect(html).toContain('tabindex="0"')
    expect(html).toContain('id="inner"')
  })
})
