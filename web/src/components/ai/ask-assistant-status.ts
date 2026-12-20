import { agentStateLabel, type AgentState } from './agent-state'
import type { AskAssistantNotice } from './use-ask-assistant-thread'

export interface AskAssistantStatusInput {
  /** Approvals the person has to decide. */
  approvals: number
  /** A turn is waiting for the Engine. */
  pending: boolean
  notice: AskAssistantNotice | null
}

/** The header's state, one of the glyph states; null when nothing is happening. Waiting outranks everything. */
export function askAssistantStatus({ approvals, pending, notice }: AskAssistantStatusInput): { state: AgentState; text: string } | null {
  if (approvals > 0) return { state: 'waiting', text: agentStateLabel.waiting }
  if (pending) return { state: 'thinking', text: agentStateLabel.thinking }
  if (notice?.kind === 'failed') return { state: 'error', text: agentStateLabel.error }
  if (notice?.kind === 'done') return { state: 'done', text: agentStateLabel.done }
  return null
}
