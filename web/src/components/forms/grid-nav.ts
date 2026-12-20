export interface GridPos {
  row: number
  col: number
}

export type GridKey = 'ArrowUp' | 'ArrowDown' | 'ArrowLeft' | 'ArrowRight' | 'Tab' | 'ShiftTab' | 'Enter'

/** Next cell for a key press; `addRow` is true when Enter/Tab leaves the last row. */
export function nextPos(pos: GridPos, key: GridKey, rows: number, cols: number): GridPos & { addRow: boolean } {
  const { row, col } = pos
  const last = rows - 1
  const clamp = (r: number, c: number) => ({ row: Math.min(Math.max(r, 0), last), col: Math.min(Math.max(c, 0), cols - 1) })
  switch (key) {
    case 'ArrowUp':
      return { ...clamp(row - 1, col), addRow: false }
    case 'ArrowDown':
      return { ...clamp(row + 1, col), addRow: false }
    case 'ArrowLeft':
      return { ...clamp(row, col - 1), addRow: false }
    case 'ArrowRight':
      return { ...clamp(row, col + 1), addRow: false }
    case 'ShiftTab':
      return col > 0 ? { ...clamp(row, col - 1), addRow: false } : { ...clamp(row - 1, cols - 1), addRow: false }
    case 'Tab':
      if (col < cols - 1) return { ...clamp(row, col + 1), addRow: false }
      return row < last ? { ...clamp(row + 1, 0), addRow: false } : { row: rows, col: 0, addRow: true }
    case 'Enter':
      return row < last ? { ...clamp(row + 1, col), addRow: false } : { row: rows, col, addRow: true }
  }
}
