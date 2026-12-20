// Cell value helpers shared by the record table body, its inline editor and the quick-entry row.

export function isCheckedValue(value: unknown): boolean {
  return value === true || value === 1 || ['1', 'true', 'yes', 'on'].includes(String(value).trim().toLowerCase())
}

export function quickEntryInputType(field: { fieldtype: string; options?: string }): string {
  if (field.fieldtype === 'Date') return 'date'
  if (field.fieldtype === 'Datetime') return 'datetime-local'
  if (field.fieldtype === 'Time') return 'time'
  if (['Int', 'Float', 'Currency', 'Percent'].includes(field.fieldtype)) return 'number'
  if (field.options === 'Email') return 'email'
  if (field.options === 'Phone') return 'tel'
  if (field.options === 'URL') return 'url'
  return 'text'
}

// The focus bar sits on the table's first row, below the 38 px header; it glides to the keyboard row by transform.
export function focusBarTransform(index: number): string {
  return `translateY(calc(38px + var(--ws-row-h) * ${index}))`
}
