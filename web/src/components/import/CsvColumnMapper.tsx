import type { Field } from '@/types/undakit'
import { mappableFields, type ImportMapping } from '@/lib/api/csv-import'
import { SelectField } from '@/components/ui/select-field'

interface Props {
  header: string[]
  fields: Field[]
  mapping: ImportMapping
  onChange: (mapping: ImportMapping) => void
}

/** Pure mapping table: one row per CSV column, choose a target field or skip. S2b reuses it unchanged. */
export function CsvColumnMapper({ header, fields, mapping, onChange }: Props) {
  const mappable = mappableFields(fields)
  const set = (col: string, field: string) => {
    const next = { ...mapping }
    if (field) next[col] = field
    else delete next[col]
    onChange(next)
  }
  return (
    <div className="space-y-3">
      <ul className="divide-y rounded-md border">
        {header.map((col) => (
          <li key={col} className="flex items-center justify-between gap-3 p-2">
            <span className="truncate text-sm font-medium">{col}</span>
            <SelectField
              aria-label={`Field for ${col}`}
              className="h-8 rounded-md border bg-background px-2 text-sm"
              value={mapping[col] ?? ''}
              onChange={(e) => set(col, e.target.value)}
            >
              <option value="">Skip</option>
              {mappable.map((f) => (
                <option key={f.fieldname} value={f.fieldname}>{f.label || f.fieldname}</option>
              ))}
            </SelectField>
          </li>
        ))}
      </ul>
    </div>
  )
}
