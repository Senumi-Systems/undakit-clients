// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, renderHook, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fetchWorkflowCapabilities } from '@/lib/api/workflows'
import type { DocTypeSchema, Workflow } from '@/types/undakit'
import { useRecordWorkflow } from './use-record-workflow'

vi.mock('@/lib/api/workflows', () => ({ fetchWorkflowCapabilities: vi.fn() }))

const DECLARED: Workflow = { state_field: 'status', states: [{ state: 'Draft', doc_status: 0, allow_edit: 'all', style: 'default' }], transitions: [] }

function schema(workflow?: Workflow): DocTypeSchema {
  return { doctype: { name: 'Register', fields: [] } as unknown as DocTypeSchema['doctype'], permissions: {}, workflow }
}

function renderWorkflow(value: DocTypeSchema | undefined) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return renderHook(({ current }) => useRecordWorkflow('Register', current), {
    initialProps: { current: value },
    wrapper: ({ children }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>,
  })
}

afterEach(() => {
  cleanup()
  vi.clearAllMocks()
})

describe('useRecordWorkflow', () => {
  it('uses the schema workflow without asking the Engine', () => {
    const { result } = renderWorkflow(schema(DECLARED))
    expect(result.current).toBe(DECLARED)
    expect(fetchWorkflowCapabilities).not.toHaveBeenCalled()
  })

  it('maps the v2 capabilities when the schema declares no workflow', async () => {
    vi.mocked(fetchWorkflowCapabilities).mockResolvedValue({
      table: 'Register', state_field: 'status', initial_state: 'Draft', triggers: [], fields: [], actions: [], approval_policies: [],
      transitions: [{ action: 'Submit', from: 'Draft', to: 'Submitted', allowed: 'Clerk' }],
    })
    const { result } = renderWorkflow(schema())
    await waitFor(() => expect(result.current?.transitions).toHaveLength(1))
    expect(fetchWorkflowCapabilities).toHaveBeenCalledWith('Register')
    expect(result.current?.states.map((state) => state.state)).toEqual(['Draft', 'Submitted'])
    expect(result.current?.transitions[0]).toMatchObject({ action: 'Submit', allowed: 'Clerk' })
  })

  it.each([
    ['a forbidden table', Object.assign(new Error('forbidden'), { status: 403 })],
    ['a missing table', Object.assign(new Error('missing'), { status: 404 })],
    ['a network failure', new TypeError('Failed to fetch')],
  ])('has no workflow and no error for %s', async (_name, failure) => {
    vi.mocked(fetchWorkflowCapabilities).mockRejectedValue(failure)
    const { result } = renderWorkflow(schema())
    await waitFor(() => expect(fetchWorkflowCapabilities).toHaveBeenCalled())
    await waitFor(() => expect(result.current).toBeUndefined())
  })

  it('has no workflow while the schema is still loading', () => {
    const { result } = renderWorkflow(undefined)
    expect(result.current).toBeUndefined()
    expect(fetchWorkflowCapabilities).not.toHaveBeenCalled()
  })
})
