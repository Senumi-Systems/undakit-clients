import type { Document, Workflow, WorkflowTransition } from '@/types/undakit'
import { api } from './client'

/** Thrown when no configured action moves a record between the two statuses. */
export class NoStatusActionError extends Error {
  constructor(from: string, to: string) {
    super(`This record can't move from ${from} to ${to}.`)
  }
}

/** The configured action that moves a record from one status to another, if any. */
export function statusActionBetween(workflow: Workflow | undefined, from: string, to: string): WorkflowTransition | undefined {
  return workflow?.transitions.find((transition) => transition.from === from && transition.to === to)
}

interface StatusMoveResult { document?: Document }

/**
 * Moves a record to another status through its configured status action, the
 * only way the Engine accepts a status change on a workflow-managed record.
 */
export async function moveRecordStatus(input: { doctype: string; name: string; workflow: Workflow | undefined; from: string; to: string; createKey?: () => string }): Promise<Document | undefined> {
  const transition = statusActionBetween(input.workflow, input.from, input.to)
  if (!transition) throw new NoStatusActionError(input.from, input.to)
  const key = (input.createKey ?? (() => crypto.randomUUID()))()
  const result = await api.post<StatusMoveResult>('/api/v1/kernel/workflow.status_transition', {
    idempotency_key: key,
    payload: { doctype: input.doctype, name: input.name, action: transition.action },
  })
  return result?.document
}
