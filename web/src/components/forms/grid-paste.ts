import type { Field } from '@/types/undakit'

type Col = Pick<Field, 'fieldname' | 'fieldtype' | 'read_only'>

export interface PasteChange {
  row: number
  fieldname: string
  value: string
}

/** Coerce a pasted string to the grid's string value for a field type; null = reject. */
export function coerceCell(raw: string, fieldtype: string): string | null {
  const v = raw.trim()
  switch (fieldtype) {
    case 'Int': {
      const n = Number(v.replace(/[,\s]/g, ''))
      return Number.isInteger(n) && v !== '' ? String(n) : null
    }
    case 'Float':
    case 'Currency': {
      const cleaned = v.replace(/[^\d.eE+-]/g, '')
      const n = Number(cleaned)
      return /\d/.test(cleaned) && Number.isFinite(n) ? String(n) : null
    }
    case 'Date': {
      const d = new Date(v)
      return v !== '' && !Number.isNaN(d.getTime()) ? d.toISOString().slice(0, 10) : null
    }
    case 'Check':
      return /^(1|true|yes|y)$/i.test(v) ? '1' : /^(0|false|no|n)$/i.test(v) ? '0' : null
    default:
      return raw
  }
}

/** Map tab/newline clipboard text onto columns from (row, col). Invalid and read-only cells are skipped. */
export function planPaste(text: string, columns: Col[], row: number, col: number): { changes: PasteChange[]; lastRow: number } {
  const lines = text.replace(/\r\n?/g, '\n').replace(/\n$/, '').split('\n')
  const changes: PasteChange[] = []
  lines.forEach((line, i) => {
    line.split('\t').forEach((cell, j) => {
      const c = columns[col + j]
      if (!c || c.read_only) return
      const value = coerceCell(cell, c.fieldtype)
      if (value !== null) changes.push({ row: row + i, fieldname: c.fieldname, value })
    })
  })
  return { changes, lastRow: row + lines.length - 1 }
}
