import type { Field } from '@/types/undakit'

export interface ColumnTotal { fieldname: string; label: string; total: number }

/** Sum every Currency column across rows. Blank/non-numeric cells count as 0. */
export function currencyTotals(fields: Field[], rows: Record<string, unknown>[]): ColumnTotal[] {
  return fields
    .filter((f) => f.fieldtype === 'Currency')
    .map((f) => ({
      fieldname: f.fieldname,
      label: f.label,
      total: rows.reduce((sum, r) => {
        const n = Number(r[f.fieldname])
        return sum + (Number.isFinite(n) ? n : 0)
      }, 0),
    }))
}

/** Constraint messages configured on a field, deduplicated. */
export function constraintMessages(field: Field): string[] {
  return [...new Set((field.constraints ?? []).map((c) => c.message?.trim()).filter((m): m is string => !!m))]
}
