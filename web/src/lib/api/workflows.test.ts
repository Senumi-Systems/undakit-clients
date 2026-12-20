import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  cancelWorkflowInstance,
  fetchWorkflowDefinition,
  fetchWorkflowInstance,
  fetchWorkflowRunHistory,
  listWorkflowDefinitions,
  publishWorkflowDefinition,
  reconcileWorkflowInstance,
  saveWorkflowConfigurationDraft,
  startWorkflow,
  validateWorkflowDefinition,
  workflowRunActorLabel,
} from './workflows'
import type { CancelWorkflow, ReconcileWorkflow, StartWorkflow, WorkflowDefinition, WorkflowInstance } from '@/generated/engine-v2'

const originalFetch = globalThis.fetch

beforeEach(() => {
  vi.stubGlobal('document', { cookie: 'undakit_csrf=test-csrf', getElementById: () => null })
})

afterEach(() => {
  globalThis.fetch = originalFetch
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

const definition: WorkflowDefinition = {
  id: 'leave-review',
  version: 1,
  entry: 'finish',
  steps: [{ id: 'finish', kind: 'end', end: { outcome: 'complete' } }],
}

const instance: WorkflowInstance = {
  id: '01K7WORKFLOW0000000000000000',
  definition_id: 'leave-review',
  definition_version: 1,
  current_step: 'finish',
  status: 'completed',
  subject: { kind: 'Task', id: 'TASK-1', revision: '3' },
  revision: '2',
  created_at: '2026-10-16T10:00:00Z',
  updated_at: '2026-10-16T10:00:00Z',
}

describe('durable workflow API contracts', () => {
  it('decodes history with the recorded actor and presents the Engine actor clearly', async () => {
    vi.stubGlobal('window', { location: { origin: 'http://localhost', pathname: '/s/acme/workspace' } })
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ data: [{
      sequence: 1, step_id: 'notify_requester', kind: 'step_committed', status: 'completed',
      actor_id: 'undakit-workflow-runtime', created_at: '2026-12-18T08:00:00Z',
    }] }), { status: 200 })))

    const history = await fetchWorkflowRunHistory(instance.id)
    expect(history[0]?.actor_id).toBe('undakit-workflow-runtime')
    expect(workflowRunActorLabel(history[0]?.actor_id)).toBe('Undakit automation')
    expect(workflowRunActorLabel('manager-1')).toBe('manager-1')
    expect(workflowRunActorLabel()).toBeUndefined()
  })

  it('lists tenant workflows and reads a selected immutable version', async () => {
    vi.stubGlobal('window', { location: { origin: 'http://localhost', pathname: '/s/acme/workspace' } })
    const fetchSpy = vi.fn(async (input: RequestInfo | URL) => {
      if (String(input).endsWith('/workflow-definitions')) {
        return new Response(JSON.stringify({ data: [{ definition_id: definition.id, version: 1, digest: 'a'.repeat(64) }] }), { status: 200 })
      }
      return new Response(JSON.stringify({ data: {
        definition,
        reference: { definition_id: definition.id, version: 1, digest: 'a'.repeat(64) },
      } }), { status: 200 })
    })
    vi.stubGlobal('fetch', fetchSpy)
    await expect(listWorkflowDefinitions()).resolves.toMatchObject([{ definition_id: 'leave-review', version: 1 }])
    await expect(fetchWorkflowDefinition('leave-review', 1)).resolves.toMatchObject({ definition, reference: { version: 1 } })
    expect(String(fetchSpy.mock.calls[1]?.[0])).toContain('/workflow-definitions/leave-review/1')
  })

  it('validates and publishes definitions with the idempotency header', async () => {
    vi.stubGlobal('window', { location: { origin: 'http://localhost', pathname: '/s/acme/workspace' } })
    const fetchSpy = vi.fn(async (_input: RequestInfo | URL, init?: RequestInit) => {
      expect(init?.credentials).toBe('same-origin')
      if (String(_input).includes('/validate')) {
        return new Response(JSON.stringify({ data: { valid: true, issues: [] } }), { status: 200 })
      }
      return new Response(JSON.stringify({ data: { definition_id: 'leave-review', digest: 'a'.repeat(64), version: 1 } }), { status: 201 })
    })
    vi.stubGlobal('fetch', fetchSpy)

    await expect(validateWorkflowDefinition(definition)).resolves.toEqual({ valid: true, issues: [] })
    await expect(publishWorkflowDefinition(definition, 'publish-key')).resolves.toMatchObject({ definition_id: 'leave-review', version: 1 })
    expect(fetchSpy.mock.calls[1]?.[1]).toMatchObject({
      headers: expect.objectContaining({ 'Idempotency-Key': 'publish-key' }),
    })
    expect(String(fetchSpy.mock.calls[1]?.[0])).toContain('/s/acme/api/v2/workflow-definitions')
  })

  it('saves workflows into a versioned configuration draft for review', async () => {
    vi.stubGlobal('window', { location: { origin: 'http://localhost', pathname: '/s/acme/workspace' } })
    const fetchSpy = vi.fn(async (_input: RequestInfo | URL, init?: RequestInit) => {
      const body = JSON.parse(String(init?.body))
      expect(body).toEqual({ proposal_id: 'proposal-1', doctypes: [], workflow_definitions: [definition] })
      return new Response(JSON.stringify({ data: {
        proposal_id: 'proposal-1', draft_config_version_id: 'config-v2', version_num: 2,
        status: 'Draft', ordered_doctypes: [],
      } }), { status: 200 })
    })
    vi.stubGlobal('fetch', fetchSpy)

    await expect(saveWorkflowConfigurationDraft(definition, 'proposal-1')).resolves.toMatchObject({
      draft_config_version_id: 'config-v2', version_num: 2, status: 'Draft',
    })
    expect(String(fetchSpy.mock.calls[0]?.[0])).toContain('/s/acme/api/v1/system/config/drafts')
  })

  it('updates the reviewed draft and checks its active base when supplied', async () => {
    vi.stubGlobal('window', { location: { origin: 'http://localhost', pathname: '/s/acme/workspace' } })
    const fetchSpy = vi.fn(async (_input: RequestInfo | URL, init?: RequestInit) => {
      const body = JSON.parse(String(init?.body))
      expect(body).toEqual({
        proposal_id: 'proposal-edit', draft_config_version_id: 'draft-v4',
        base_config_version_id: 'active-v3', doctypes: [], workflow_definitions: [definition],
      })
      return new Response(JSON.stringify({ data: {
        proposal_id: 'proposal-edit', draft_config_version_id: 'draft-v4', version_num: 5,
        status: 'Draft', ordered_doctypes: [],
      } }), { status: 200 })
    })
    vi.stubGlobal('fetch', fetchSpy)

    await expect(saveWorkflowConfigurationDraft(definition, 'proposal-edit', 'draft-v4', 'active-v3')).resolves.toMatchObject({
      draft_config_version_id: 'draft-v4', version_num: 5, status: 'Draft',
    })
  })

  it('sends stable command keys and decodes instance reads and mutations', async () => {
    vi.stubGlobal('window', { location: { origin: 'http://localhost', pathname: '/s/acme/workspace' } })
    const fetchSpy = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      expect(input).toBeDefined()
      expect(init?.credentials).toBe('same-origin')
      return new Response(JSON.stringify({ data: instance }), { status: 200 })
    })
    vi.stubGlobal('fetch', fetchSpy)

    const start: StartWorkflow = {
      definition_id: 'leave-review', definition_version: 1,
      subject: { kind: 'Task', id: 'TASK-1', revision: '3' },
      meta: { idempotency_key: 'start-key' },
    }
    const reconcile: ReconcileWorkflow = {
      step_id: 'notify', outcome: 'confirmed_succeeded', evidence_ref: 'incident-1', reason: 'Provider verified',
      meta: { idempotency_key: 'reconcile-key' },
    }
    const cancel: CancelWorkflow = { reason: 'No longer needed', meta: { idempotency_key: 'cancel-key' } }

    await startWorkflow(start)
    await fetchWorkflowInstance(instance.id)
    await reconcileWorkflowInstance(instance.id, reconcile)
    await cancelWorkflowInstance(instance.id, cancel)

    expect(fetchSpy.mock.calls[0]?.[1]).toMatchObject({ headers: expect.objectContaining({ 'Idempotency-Key': 'start-key' }) })
    expect(String(fetchSpy.mock.calls[1]?.[0])).toContain(encodeURIComponent(instance.id))
    expect(fetchSpy.mock.calls[2]?.[1]).toMatchObject({ headers: expect.objectContaining({ 'Idempotency-Key': 'reconcile-key' }) })
    expect(fetchSpy.mock.calls[3]?.[1]).toMatchObject({ headers: expect.objectContaining({ 'Idempotency-Key': 'cancel-key' }) })
  })

  it('rejects malformed response contracts and empty publish keys', async () => {
    vi.stubGlobal('window', { location: { origin: 'http://localhost', pathname: '/s/acme/workspace' } })
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ data: { status: 'completed' } }), { status: 200 })))
    await expect(fetchWorkflowInstance(instance.id)).rejects.toThrow('Invalid Undakit contract: WorkflowInstance')
    await expect(publishWorkflowDefinition(definition, '  ')).rejects.toThrow('idempotency key is required')
  })
})
