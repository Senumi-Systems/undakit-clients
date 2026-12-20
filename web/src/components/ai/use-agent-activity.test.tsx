// @vitest-environment jsdom
import { renderHook, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import type { ReactNode } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { UndakitApiError } from '@/lib/api/client'
import { listAIRuns } from '@/lib/api/ai-chat'
import { fetchUserDirectoryByNames } from '@/lib/api/system'
import { useAgentActivity } from './use-agent-activity'

vi.mock('@/lib/api/ai-chat', () => ({ listAIRuns: vi.fn() }))
vi.mock('@/lib/api/system', () => ({ fetchUserDirectoryByNames: vi.fn() }))

afterEach(() => vi.clearAllMocks())

function renderActivity() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>
  return renderHook(() => useAgentActivity(), { wrapper })
}

describe('useAgentActivity', () => {
  it('reads the run list and maps it to rows', async () => {
    vi.mocked(listAIRuns).mockResolvedValue({
      total: 1,
      runs: [{ id: 'R1', status: 'failed', created_at: new Date().toISOString(), completed_at: null, cancelled_at: null, summary: 'Stock count failed', asked_by: 'usr_1', approved_by: ['usr_2'] }],
    })
    vi.mocked(fetchUserDirectoryByNames).mockResolvedValue([{ name: 'usr_2', email: 'joseph@example.test', full_name: 'Joseph K.' }])
    const { result } = renderActivity()
    await waitFor(() => { expect(result.current.entries?.[0]?.approvedBy).toBe('Joseph K.') })
    expect(fetchUserDirectoryByNames).toHaveBeenCalledWith(['usr_2'])
    expect(result.current.entries?.[0]).toMatchObject({ id: 'R1', state: 'error', what: 'Stock count failed' })
    expect(result.current.error).toBeNull()
  })

  it('reports an old Engine (404, no run list) as null, not as an error', async () => {
    vi.mocked(listAIRuns).mockRejectedValue(new UndakitApiError('Not found', 'not_found', 404))
    const { result } = renderActivity()
    await waitFor(() => { expect(result.current.entries).toBeNull() })
    expect(result.current.error).toBeNull()
  })

  it('reports other failures as an error line', async () => {
    vi.mocked(listAIRuns).mockRejectedValue(new UndakitApiError('Engine timeout', 'timeout', 504))
    const { result } = renderActivity()
    await waitFor(() => { expect(result.current.error).toBe('Engine timeout') })
    expect(result.current.entries).toBeUndefined()
  })
})
