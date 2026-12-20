import type { Workflow, WorkflowState, WorkflowTransition } from '@/types/undakit'
import { transitionMayRun } from '@/lib/record-workflow'

export type PanelActionVariant = 'default' | 'outline' | 'destructive'

export interface PanelAction {
  transition: WorkflowTransition
  variant: PanelActionVariant
}

// Danger states are the cancelled-like endings; the progress strip leaves them out.
function isDangerState(state: WorkflowState | undefined): boolean {
  return state?.style === 'danger'
}

// The state a delete moves a draft into; its confirm reads "The draft is removed".
export function isDeletionState(state: string): boolean {
  return state.toLowerCase() === 'deleted'
}

// The first word of an action label: the verb in a confirm title ("Cancel sale" -> "Cancel").
export function actionVerb(label: string): string {
  return label.trim().split(/\s+/)[0] ?? ''
}

export function progressStates(workflow: Workflow | undefined): WorkflowState[] {
  return (workflow?.states ?? []).filter((state) => !isDangerState(state))
}

// Index of the current status on the strip, or -1 when it is not there (no status, or a danger state).
export function progressIndex(states: WorkflowState[], status: unknown): number {
  if (status == null || status === '') return -1
  return states.findIndex((state) => state.state === String(status))
}

// The transitions the viewer may run from the current status, in workflow order. The first is the
// primary action; a transition into a danger state is destructive. Transitions with a condition or
// required fields need more input than a button gives, so they are left out (as the list's bulk menu does).
export function panelActions(workflow: Workflow | undefined, status: unknown, roles: readonly string[] | undefined): PanelAction[] {
  if (!workflow || status == null || status === '') return []
  const available = (workflow.transitions ?? []).filter((transition) => transition.from === String(status) && transitionMayRun(transition.allowed, roles) && !transition.condition && !transition.require_fields?.length)
  return available.map((transition, index) => {
    if (isDangerState(workflow.states.find((state) => state.state === transition.to))) return { transition, variant: 'destructive' }
    return { transition, variant: index === 0 ? 'default' : 'outline' }
  })
}
