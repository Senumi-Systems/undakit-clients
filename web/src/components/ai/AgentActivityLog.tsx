import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import { AgentGlyph, type AgentState } from './AgentStatus'
import { agentStateLabel } from './agent-state'

/** How many rows show before "Show more". */
const FIRST_ROWS = 10

const NOTE = 'm-0 text-[13px] text-ws-ink-3'

export interface AgentActivityEntry {
  id: string
  /** Time as the list shows it, for example "11:42" or "Yesterday". */
  time: string
  state: AgentState
  /** What happened, in words. */
  what: string
  approvedBy?: string
  /** The run's status in words; falls back to the glyph state's label. */
  status?: string
}

/**
 * The signed-in person's own requests to the assistant, newest first. `undefined` is loading,
 * `null` means the Engine cannot list runs yet, which is said plainly rather than shown as an empty log.
 */
export function AgentActivityLog({ entries, error }: { entries: AgentActivityEntry[] | null | undefined; error?: string | null }) {
  const [shown, setShown] = useState(FIRST_ROWS)
  return (
    <section aria-labelledby="activity-heading" className="flex flex-col gap-3 rounded-2xl border border-ws-line bg-ws-paper p-5">
      <div className="flex flex-col gap-1">
        <h3 id="activity-heading" className="m-0 text-[15px] font-semibold text-ws-ink">Activity</h3>
        <p className="m-0 text-[13px] text-ws-ink-3">Your requests to the assistant, newest first.</p>
      </div>
      {error ? (
        <p role="alert" className={cn(NOTE, 'text-ws-red')}>{error}</p>
      ) : entries === undefined ? (
        <div aria-hidden="true" data-skel className="h-10 rounded-lg" />
      ) : entries === null ? (
        <p className={NOTE}>Activity is not available yet.</p>
      ) : entries.length === 0 ? (
        <p className={NOTE}>Nothing has run yet.</p>
      ) : (
        <>
          <ol className="m-0 list-none p-0">
            {entries.slice(0, shown).map((entry) => (
              <li key={entry.id} className="flex items-start gap-3 border-t border-ws-line py-2.5 first:border-t-0">
                <span className="w-14 shrink-0 pt-0.5 text-xs tabular-nums text-ws-ink-3">{entry.time}</span>
                <AgentGlyph state={entry.state} size={16} decorative className="mt-0.5 shrink-0" />
                <span className="flex min-w-0 flex-1 flex-col">
                  <span className="text-sm text-ws-ink">{entry.what}</span>
                  <span className="text-xs text-ws-ink-3">
                    {entry.status ?? agentStateLabel[entry.state]}
                    {entry.approvedBy && ` · approved by ${entry.approvedBy}`}
                  </span>
                </span>
                {/* TODO(design-data): rows open the run, and Undo appears where the Engine can reverse a change. Neither exists yet. */}
              </li>
            ))}
          </ol>
          {entries.length > shown && (
            <Button type="button" variant="quiet" size="sm" className="self-start" onClick={() => setShown(entries.length)}>
              Show more
            </Button>
          )}
        </>
      )}
    </section>
  )
}
