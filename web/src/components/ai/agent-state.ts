export type AgentState = 'thinking' | 'reading' | 'planning' | 'waiting' | 'running' | 'writing' | 'done' | 'error' | 'event' | 'handed' | 'queued'

// Final states never animate after they arrive. They are listed here so the motion tests can check it.
export const finalAgentStates: readonly AgentState[] = ['done', 'error', 'handed']

// Default words a screen reader announces. Callers pass `label` when the run knows more (for example the source names or the step count).
export const agentStateLabel: Record<AgentState, string> = {
  thinking: 'Thinking…',
  reading: 'Reading sources',
  planning: 'Planning',
  waiting: 'Waiting for your approval',
  running: 'Running',
  writing: 'Writing an answer',
  done: 'Done',
  error: 'Something went wrong',
  event: 'New update',
  handed: 'Handed back to you',
  queued: 'Waiting for connection',
}
