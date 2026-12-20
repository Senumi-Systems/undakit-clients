// @vitest-environment jsdom
import { act, renderHook, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import type { ReactNode } from 'react'
import type * as AIChat from '@/lib/api/ai-chat'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { UndakitApiError } from '@/lib/api/client'
import { cancelAIRun, fetchAIChatConversation, sendAIChatMessage } from '@/lib/api/ai-chat'
import { fetchAiApprovals } from '@/lib/api/approvals'
import { useAskAssistantThread } from './use-ask-assistant-thread'

vi.mock('@/lib/api/ai-chat', async (importOriginal) => ({
  ...(await importOriginal<typeof AIChat>()),
  fetchAIChatConversation: vi.fn(),
  sendAIChatMessage: vi.fn(),
  cancelAIRun: vi.fn(),
}))
vi.mock('@/lib/api/approvals', () => ({
  fetchAiApprovals: vi.fn(),
  grantAiApproval: vi.fn(),
}))

const context = { pathname: '/workspace/customer' }

function wrapper(client: QueryClient) {
  return ({ children }: { children: ReactNode }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>
}

/** A send that waits until its signal aborts, as a stopped device's request does. */
function hangingSend() {
  let signal: AbortSignal | undefined
  vi.mocked(sendAIChatMessage).mockImplementation((_text, _context, options) => {
    signal = options?.signal
    return new Promise((_resolve, reject) => signal?.addEventListener('abort', () => { reject(new DOMException('aborted', 'AbortError')) }))
  })
  return () => signal
}

beforeEach(() => {
  vi.mocked(fetchAIChatConversation).mockResolvedValue({ messages: [] })
  vi.mocked(fetchAiApprovals).mockResolvedValue([])
  vi.mocked(cancelAIRun).mockResolvedValue({ run_id: 'run', status: 'cancelled' })
})

afterEach(() => vi.clearAllMocks())

function setup() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return renderHook(({ ctx }: { ctx: typeof context }) => useAskAssistantThread(ctx), {
    initialProps: { ctx: context },
    wrapper: wrapper(client),
  })
}

describe('useAskAssistantThread stop', () => {
  it('cancels the run it sent, by the run id it sent', async () => {
    hangingSend()
    const { result } = setup()
    act(() => { void result.current.ask('Draft a reminder') })
    await waitFor(() => { expect(sendAIChatMessage).toHaveBeenCalled() })
    const runId = vi.mocked(sendAIChatMessage).mock.calls[0][2]?.runId
    expect(runId).toMatch(/^[0-9A-HJKMNP-TV-Z]{26}$/)

    act(() => { result.current.stop() })

    expect(cancelAIRun).toHaveBeenCalledWith(runId)
    await waitFor(() => { expect(result.current.notice).toEqual({ kind: 'stopped', cancelled: true }) })
  })

  it('swallows a cancel the Engine refuses (old Engine, or run already finished)', async () => {
    hangingSend()
    vi.mocked(cancelAIRun).mockRejectedValue(new UndakitApiError('Not found', 'ai_run.not_found', 404))
    const { result } = setup()
    act(() => { void result.current.ask('Draft a reminder') })
    await waitFor(() => { expect(sendAIChatMessage).toHaveBeenCalled() })

    act(() => { result.current.stop() })

    await waitFor(() => { expect(cancelAIRun).toHaveBeenCalled() })
    // The run was not confirmed cancelled, so the notice keeps saying it may still finish.
    await waitFor(() => { expect(result.current.notice).toEqual({ kind: 'stopped' }) })
  })

  it('shows the stopped notice and no answer when the reply says the run was cancelled elsewhere', async () => {
    vi.mocked(sendAIChatMessage).mockResolvedValue({ reply: '', status: 'cancelled' })
    const { result } = setup()
    await act(async () => { await result.current.ask('Draft a reminder') })

    expect(result.current.notice).toEqual({ kind: 'stopped', cancelled: true })
    expect(result.current.messages).toEqual([])
    expect(cancelAIRun).not.toHaveBeenCalled()
  })

  it('leaving the context stops the wait but does not cancel the run', async () => {
    hangingSend()
    const { result, rerender, unmount } = setup()
    act(() => { void result.current.ask('Draft a reminder') })
    await waitFor(() => { expect(sendAIChatMessage).toHaveBeenCalled() })

    rerender({ ctx: { pathname: '/workspace/supplier' } })
    unmount()

    expect(cancelAIRun).not.toHaveBeenCalled()
  })
})
