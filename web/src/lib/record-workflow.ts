import type { WorkflowTableCapability } from '@/lib/api/workflows'
import type { Workflow, WorkflowState, WorkflowTransition } from '@/types/undakit'

// The Engine lets this role run any transition, as it does in the status policy check.
const ADMIN_ROLE = 'Administrator'

// Name patterns for the tone of a state the Engine gives no style for. Danger is checked first, so a
// cancelled-like ending never reads as done. Anything not matched is on the main path: info.
const dangerName = /\b(cancel|void|reject|declin|fail|lost)/i
const successName = /\b(paid|done|complete|approved|closed|delivered|received)/i
const defaultName = /^(draft|new|open)$/i

export function styleFromStateName(name: string): WorkflowState['style'] {
  const trimmed = name.trim()
  if (dangerName.test(trimmed)) return 'danger'
  if (successName.test(trimmed)) return 'success'
  if (defaultName.test(trimmed)) return 'default'
  return 'info'
}

/**
 * Maps the Engine's v2 capabilities for a table to the workflow shape the views read. States run
 * initial state first, then each from and to in transition order, without repeats. No transitions means no workflow.
 */
export function workflowFromCapability(capability: WorkflowTableCapability): Workflow | undefined {
  const transitions = capability.transitions ?? []
  if (transitions.length === 0) return undefined
  const names: string[] = []
  const addState = (name: string | undefined) => {
    if (name && !names.includes(name)) names.push(name)
  }
  addState(capability.initial_state)
  for (const transition of transitions) {
    addState(transition.from)
    addState(transition.to)
  }
  // The capability carries no style or doc status per state, so the tone comes from the state name.
  const states: WorkflowState[] = names.map((state) => ({ state, doc_status: 0, allow_edit: '', style: styleFromStateName(state) }))
  const mapped: WorkflowTransition[] = transitions.map((transition) => ({
    action: transition.action,
    from: transition.from,
    to: transition.to,
    allowed: transition.allowed ?? '',
    require_fields: transition.required_fields ?? [],
  }))
  return { state_field: capability.state_field ?? '', states, transitions: mapped }
}

/**
 * Whether one of the user's roles may run a transition. The Engine sends the allowed roles comma-joined;
 * none (or "all") means anyone may run it, and the admin role may run any transition.
 */
export function transitionMayRun(allowed: string | undefined, roles: readonly string[] | undefined): boolean {
  const required = (allowed ?? '').split(',').map((role) => role.trim()).filter(Boolean)
  if (required.length === 0 || required.includes('all')) return true
  const held = roles ?? []
  return held.includes(ADMIN_ROLE) || required.some((role) => held.includes(role))
}
