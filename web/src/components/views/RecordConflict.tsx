import { Button } from '@/components/ui/button'
import type { Field } from '@/types/undakit'

function formatConflictValue(value: unknown): string {
  if (value == null || value === '') return 'Empty'
  if (typeof value === 'object') return JSON.stringify(value)
  return String(value)
}

export interface RecordConflictProps {
  /** The latest saved values, loaded after a save was refused because the record changed. */
  latest: Record<string, unknown>
  formData: Record<string, unknown>
  collidingFields: Field[]
  choices: Record<string, 'mine' | 'latest'>
  onChoose: (fieldname: string, choice: 'mine' | 'latest') => void
  onMerge: () => void
}

// Shown in the record panel when someone else saved the record while this edit was open. Where both versions changed
// the same field, the person picks which value to keep; the rest are combined.
export function RecordConflict({ latest, formData, collidingFields, choices, onChoose, onMerge }: RecordConflictProps) {
  return (
    <section className="rounded-lg border border-amber-500/40 bg-amber-50/70 p-4 text-sm dark:bg-amber-950/20" aria-labelledby="record-conflict-title">
      <h2 id="record-conflict-title" className="m-0 text-sm font-semibold">This record changed while you were editing</h2>
      <p className="mt-1 text-ws-ink-3">Your edits are still here. We loaded the latest saved values; choose which value to keep where both versions changed the same field.</p>
      {collidingFields.length > 0 ? (
        <div className="mt-3 flex flex-col gap-2">
          {collidingFields.map((field) => (
            <div key={field.fieldname} className="grid gap-2 rounded-md border bg-background/80 p-3 sm:grid-cols-[minmax(8rem,0.7fr)_1fr_1fr]">
              <strong className="self-center">{field.label || field.fieldname}</strong>
              <div className="min-w-0"><span className="block text-xs text-ws-ink-3">Your edit</span><span className="block break-words">{formatConflictValue(formData[field.fieldname])}</span></div>
              <div className="min-w-0">
                <span className="block text-xs text-ws-ink-3">Latest saved</span>
                <span className="block break-words">{formatConflictValue(latest[field.fieldname])}</span>
                <div className="mt-2 flex flex-wrap gap-2">
                  <Button type="button" size="sm" variant={choices[field.fieldname] === 'mine' ? 'default' : 'outline'} aria-pressed={choices[field.fieldname] === 'mine'} onClick={() => onChoose(field.fieldname, 'mine')}>Keep mine</Button>
                  <Button type="button" size="sm" variant={choices[field.fieldname] === 'latest' ? 'default' : 'outline'} aria-pressed={choices[field.fieldname] === 'latest'} onClick={() => onChoose(field.fieldname, 'latest')}>Use latest</Button>
                </div>
              </div>
            </div>
          ))}
        </div>
      ) : <p className="mt-3 rounded-md border bg-background/80 p-3">No fields were changed by both people. Your edits can be combined with the latest version.</p>}
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <Button type="button" size="sm" onClick={onMerge}>Use these values and review</Button>
        <span className="text-xs text-ws-ink-3">You can review the merged record before saving it.</span>
      </div>
    </section>
  )
}
