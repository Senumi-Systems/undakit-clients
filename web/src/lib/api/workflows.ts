import {
  decodeContract,
  type CancelWorkflow,
  type ConfigurationDraftResultV2,
  type DefinitionVersionRef,
  type ReconcileWorkflow,
  type StartWorkflow,
  type ValidationResult,
  type WorkflowDefinition,
  type WorkflowHistoryEntry,
  type WorkflowInstance,
} from '@/generated/engine-v2'
import { api } from './client'
import { actorDisplayName } from '@/lib/actor-label'

/** Validates a published workflow definition, including its record trigger. */
export async function validateWorkflowDefinition(definition: WorkflowDefinition): Promise<ValidationResult> {
  decodeContract<WorkflowDefinition>('WorkflowDefinition', definition)
  return decodeContract<ValidationResult>(
    'ValidationResult',
    await api.post<unknown>('/api/v2/workflow-definitions/validate', definition),
  )
}

export interface WorkflowPreviewRun {
  id: string
  definition_id: string
  definition_version: number
  definition_digest: string
  status: 'succeeded' | 'failed'
  outcome?: string
  steps: Array<{ step_id: string; kind: string; result: string }>
  failure?: string
  created_at: string
}

export async function previewWorkflowDefinition(
  definition: WorkflowDefinition,
  record: Record<string, unknown>,
): Promise<WorkflowPreviewRun> {
  decodeContract<WorkflowDefinition>('WorkflowDefinition', definition)
  return api.post('/api/v2/workflow-definitions/preview', { definition, record })
}

export async function listWorkflowPreviews(): Promise<WorkflowPreviewRun[]> {
  return api.get<WorkflowPreviewRun[]>('/api/v2/workflow-previews?limit=20')
}

export async function listWorkflowDefinitions(): Promise<DefinitionVersionRef[]> {
  const values = await api.get<unknown[]>('/api/v2/workflow-definitions')
  return values.map((value) => decodeContract<DefinitionVersionRef>('DefinitionVersionRef', value))
}

export interface WorkflowTableCapability {
  table: string
  state_field?: string
  initial_state?: string
  triggers: string[]
  fields: { name: string; label: string; type: string; options?: string }[]
  actions: WorkflowActionCapability[]
  approval_policies: string[]
  approval_availability?: { policy_id: string; availability_known: boolean; eligible_reviewer_available: boolean }[]
  transitions: { action: string; from: string; to: string; allowed?: string; required_fields?: string[] }[]
  blockers?: string[]
}

export interface WorkflowActionCapability {
  name: string
  version: number
  class: string
  input_schema: string
  input_schema_ref: { id: string; version: number }
  input_definition?: Record<string, unknown>
  output_schema_ref: { id: string; version: number }
  output_definition?: Record<string, unknown>
  required_permission: { resource: string; operation: string; owner_only?: boolean }
}

export async function fetchWorkflowCapabilities(table: string): Promise<WorkflowTableCapability> {
  return api.get<WorkflowTableCapability>(`/api/v2/workflow-capabilities/${encodeURIComponent(table)}`)
}

export async function fetchWorkflowDefinition(id: string, version: number): Promise<{ definition: WorkflowDefinition; reference: DefinitionVersionRef }> {
  const value = await api.get<{ definition: unknown; reference: unknown }>(`/api/v2/workflow-definitions/${encodeURIComponent(id)}/${version}`)
  return {
    definition: decodeContract<WorkflowDefinition>('WorkflowDefinition', value.definition),
    reference: decodeContract<DefinitionVersionRef>('DefinitionVersionRef', value.reference),
  }
}

/** Publishes an immutable definition version. Retries must reuse the same key. */
export async function publishWorkflowDefinition(
  definition: WorkflowDefinition,
  idempotencyKey: string,
): Promise<DefinitionVersionRef> {
  decodeContract<WorkflowDefinition>('WorkflowDefinition', definition)
  if (!idempotencyKey.trim()) throw new TypeError('A workflow definition idempotency key is required')
  return decodeContract<DefinitionVersionRef>(
    'DefinitionVersionRef',
    await api.post<unknown>('/api/v2/workflow-definitions', definition, undefined, { 'Idempotency-Key': idempotencyKey }),
  )
}

/** Saves a validated workflow into the tenant's versioned configuration draft.
 * Activation remains an explicit review step in Configuration versions.
 */
export async function saveWorkflowConfigurationDraft(
  definition: WorkflowDefinition,
  proposalId: string,
  draftConfigVersionId?: string,
  baseConfigVersionId?: string,
): Promise<ConfigurationDraftResultV2> {
  decodeContract<WorkflowDefinition>('WorkflowDefinition', definition)
  if (!proposalId.trim()) throw new TypeError('A configuration proposal id is required')
  const result = await api.post<unknown>('/api/v1/system/config/drafts', {
    proposal_id: proposalId,
    ...(draftConfigVersionId ? { draft_config_version_id: draftConfigVersionId } : {}),
    ...(baseConfigVersionId ? { base_config_version_id: baseConfigVersionId } : {}),
    doctypes: [],
    workflow_definitions: [definition],
  })
  return decodeContract<ConfigurationDraftResultV2>('ConfigurationDraftResultV2', result)
}

/** Starts a durable instance using the authenticated Engine identity. */
export async function startWorkflow(command: StartWorkflow): Promise<WorkflowInstance> {
  decodeContract<StartWorkflow>('StartWorkflow', command)
  return decodeContract<WorkflowInstance>(
    'WorkflowInstance',
    await api.post<unknown>('/api/v2/workflow-instances', command, undefined, {
      'Idempotency-Key': command.meta.idempotency_key,
    }),
  )
}

export async function fetchWorkflowInstance(id: string): Promise<WorkflowInstance> {
  return decodeContract<WorkflowInstance>(
    'WorkflowInstance',
    await api.get<unknown>(`/api/v2/workflow-instances/${encodeURIComponent(id)}`),
  )
}

export async function listWorkflowRuns(): Promise<WorkflowInstance[]> {
  const values = await api.get<unknown[]>('/api/v2/workflow-instances')
  return values.map((value) => decodeContract<WorkflowInstance>('WorkflowInstance', value))
}

export type WorkflowRunHistoryEntry = WorkflowHistoryEntry

export async function fetchWorkflowRunHistory(id: string): Promise<WorkflowRunHistoryEntry[]> {
  const entries = await api.get<unknown[]>(`/api/v2/workflow-instances/${encodeURIComponent(id)}/history`)
  return entries.map((entry) => decodeContract<WorkflowRunHistoryEntry>('WorkflowHistoryEntry', entry))
}

export function workflowRunActorLabel(actorID?: string): string | undefined {
  return actorDisplayName(actorID)
}

export async function reconcileWorkflowInstance(id: string, command: ReconcileWorkflow): Promise<WorkflowInstance> {
  decodeContract<ReconcileWorkflow>('ReconcileWorkflow', command)
  return decodeContract<WorkflowInstance>(
    'WorkflowInstance',
    await api.post<unknown>(
      `/api/v2/workflow-instances/${encodeURIComponent(id)}/reconcile`,
      command,
      undefined,
      { 'Idempotency-Key': command.meta.idempotency_key },
    ),
  )
}

export async function cancelWorkflowInstance(id: string, command: CancelWorkflow): Promise<WorkflowInstance> {
  decodeContract<CancelWorkflow>('CancelWorkflow', command)
  return decodeContract<WorkflowInstance>(
    'WorkflowInstance',
    await api.post<unknown>(
      `/api/v2/workflow-instances/${encodeURIComponent(id)}/cancel`,
      command,
      undefined,
      { 'Idempotency-Key': command.meta.idempotency_key },
    ),
  )
}
