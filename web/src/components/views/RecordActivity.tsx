import type { RecordHistoryEntry } from '@/lib/api/resources'
import { Avatar } from '@/components/ui/avatar'
import { formatTableDate } from './table-format'

export interface RecordActivityProps {
  entries: RecordHistoryEntry[]
  /** Display names by actor ID, from the user directory; an actor without a name shows as its ID. */
  labels: Map<string, string>
}

// One line per history entry, built from the entry's action and the fields it changed.
function summary(entry: RecordHistoryEntry): string {
  if (entry.summary) return entry.summary
  if (entry.action === 'created') return 'Record created'
  if (entry.action === 'deleted') return 'Record deleted'
  const changed = (entry.changes ?? []).map((change) => change.field_label).filter(Boolean)
  return changed.length > 0 ? `Changed ${changed.join(', ')}` : 'Record updated'
}

// The record's activity, newest first as the Engine returns it. Each entry: who, when, and what changed.
export function RecordActivity({ entries, labels }: RecordActivityProps) {
  // TODO(design-data): notes ("Add a note" and its list) need an Engine notes endpoint; Studio has none yet, so the tab shows the record history only.
  if (entries.length === 0) return <p role="status" className="text-sm text-ws-ink-3">No activity yet.</p>
  return (
    <ol aria-label="Activity" className="m-0 flex list-none flex-col gap-3 p-0">
      {entries.map((entry, index) => {
        const who = entry.actor
          ? (labels.get(entry.actor) ?? (entry.actor === 'undakit-workflow-runtime' ? 'Undakit' : entry.actor))
          : 'System'
        if (entry.action === 'emailed' || entry.action === 'email_failed') {
          return (
            <li key={`${entry.created_at}-${index}`} className="flex gap-2.5">
              <div className="flex min-w-0 flex-col gap-0.5">
                <div className="flex flex-wrap items-baseline gap-2 text-xs text-ws-ink-3">
                  <strong className="text-sm text-ws-ink">{who}</strong>
                  <span>{formatTableDate(entry.created_at, 'Datetime')}</span>
                </div>
                <p className="m-0 text-sm leading-normal text-ws-ink-2">{summary(entry)}</p>
              </div>
            </li>
          )
        }
        return (
          <li key={`${entry.created_at}-${index}`} className="flex gap-2.5">
            {entry.actor ? <Avatar name={who} /> : <span className="grid size-8 shrink-0 place-items-center text-ws-ink-3" aria-hidden="true">•</span>}
            <div className="flex min-w-0 flex-col gap-0.5">
              <div className="flex flex-wrap items-baseline gap-2 text-xs text-ws-ink-3">
                <strong className="text-sm text-ws-ink">{who}</strong>
                <span>{formatTableDate(entry.created_at, 'Datetime')}</span>
              </div>
              <p className="m-0 text-sm leading-normal text-ws-ink-2">{summary(entry)}</p>
              {entry.comment && <p className="m-0 whitespace-pre-wrap text-sm leading-normal text-ws-ink-3">{entry.comment}</p>}
            </div>
          </li>
        )
      })}
    </ol>
  )
}
