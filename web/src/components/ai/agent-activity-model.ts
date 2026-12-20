import type { AIRun } from '@/lib/api/ai-chat'
import { agentStateLabel, type AgentState } from './agent-state'
import type { AgentActivityEntry } from './AgentActivityLog'

/**
 * The glyph state of a run status. There is no "stopped" glyph, so the two
 * states that need the person to step in show as "Handed back to you":
 * a partial run waits for them to finish the rest, and a cancelled run was
 * stopped and is theirs to restart.
 */
export function runStatusState(status: string): AgentState {
  switch (status) {
    case 'planning': return 'planning'
    case 'in_progress': return 'running'
    case 'pending_approval': return 'waiting'
    case 'partial': return 'handed'
    case 'cancelled': return 'handed'
    case 'completed': return 'done'
    case 'failed': return 'error'
    default: return 'event'
  }
}

/** "11:42" today, "Yesterday", or a short date ("3 Dec") for older runs. */
export function activityTime(iso: string, now: Date = new Date()): string {
  const time = new Date(iso)
  const yesterday = new Date(now)
  yesterday.setDate(now.getDate() - 1)
  if (time.toDateString() === now.toDateString()) {
    return `${String(time.getHours()).padStart(2, '0')}:${String(time.getMinutes()).padStart(2, '0')}`
  }
  if (time.toDateString() === yesterday.toDateString()) return 'Yesterday'
  return new Intl.DateTimeFormat(undefined, { day: 'numeric', month: 'short' }).format(time)
}

/**
 * One activity row. The list holds only the signed-in person's own requests, so it does not repeat who asked.
 * `names` maps user ids to display names; an id with no name shows as itself.
 */
/** The run's status in words for the row's second line. Says "Stopped" where the glyph shows a hand-back. */
const statusWords: Record<string, string> = {
  planning: 'Running',
  in_progress: 'Running',
  pending_approval: 'Waiting for approval',
  partial: 'Handed back to you',
  cancelled: 'Stopped',
  completed: 'Done',
  failed: 'Failed',
}

export function runToActivityEntry(run: AIRun, now?: Date, names: ReadonlyMap<string, string> = new Map()): AgentActivityEntry {
  const state = runStatusState(run.status)
  return {
    id: run.id,
    time: activityTime(run.created_at, now),
    state,
    what: run.summary || agentStateLabel[state],
    status: statusWords[run.status] ?? agentStateLabel[state],
    approvedBy: run.approved_by.length > 0 ? run.approved_by.map((id) => names.get(id) ?? id).join(', ') : undefined,
  }
}
