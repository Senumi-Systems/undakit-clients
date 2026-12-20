// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider, onlineManager } from '@tanstack/react-query'
import { createMemoryHistory, createRootRoute, createRouter, RouterProvider } from '@tanstack/react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type * as AIChat from '@/lib/api/ai-chat'
import { UndakitApiError } from '@/lib/api/client'
import { useAskAssistantStore } from '@/lib/ask-assistant-store'
import { cancelAIRun, fetchAIChatConversation, sendAIChatMessage } from '@/lib/api/ai-chat'
import { fetchAiApprovals, grantAiApproval } from '@/lib/api/approvals'
import { fetchNavigation } from '@/lib/api/system'
import type { NavigationConfig } from '@/types/api'
import { AskAssistantHost } from './AskAssistantHost'
import { AskAssistantPill } from './AskAssistantButton'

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
vi.mock('@/lib/api/system', () => ({
  fetchNavigation: vi.fn(),
  navigationQueryKey: () => ['navigation', 'test'],
}))

const context = { pathname: '/workspace/customer', doctype: 'Customer', documentName: 'C-1' }

async function renderPanel(ui: React.ReactNode = <AskAssistantHost />, path = '/workspace/customer') {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  const rootRoute = createRootRoute({ component: () => <QueryClientProvider client={client}>{ui}</QueryClientProvider> })
  const router = createRouter({ routeTree: rootRoute, history: createMemoryHistory({ initialEntries: [path] }) })
  await router.load()
  return render(<RouterProvider router={router} />)
}

beforeEach(() => {
  vi.mocked(fetchAIChatConversation).mockResolvedValue({ messages: [] })
  vi.mocked(fetchAiApprovals).mockResolvedValue([])
  vi.mocked(cancelAIRun).mockResolvedValue({ run_id: 'run', status: 'cancelled' })
  vi.mocked(fetchNavigation).mockResolvedValue({ insights: true } as NavigationConfig)
})

afterEach(() => {
  cleanup()
  vi.clearAllMocks()
  Object.defineProperty(navigator, 'onLine', { configurable: true, value: true })
  // React Query pauses queries while it believes it is offline; the offline test flipped that.
  onlineManager.setOnline(true)
  useAskAssistantStore.setState({ open: false, minimised: false, context: {} })
})

describe('Ask Assistant entry and host', () => {
  it.each([
    { key: 'j', ctrlKey: true, metaKey: false },
    { key: 'J', ctrlKey: false, metaKey: true },
  ])('opens with Ctrl or Command J ($key)', async (init) => {
    await renderPanel()
    fireEvent.keyDown(window, init)
    expect(screen.getByRole('dialog', { name: 'Ask Assistant' })).toBeTruthy()
    expect(useAskAssistantStore.getState().context.pathname).toBe(window.location.pathname)
  })

  it('closes on a second Ctrl J and ignores J without a modifier', async () => {
    await renderPanel()
    fireEvent.keyDown(window, { key: 'j' })
    expect(screen.queryByRole('dialog')).toBeNull()
    fireEvent.keyDown(window, { key: 'j', ctrlKey: true })
    fireEvent.keyDown(window, { key: 'j', ctrlKey: true })
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it('the top bar pill opens the panel on the current page', async () => {
    await renderPanel(<><AskAssistantPill /><AskAssistantHost /></>, '/workspace/customer')
    fireEvent.click(screen.getByRole('button', { name: 'Ask Assistant' }))
    expect(useAskAssistantStore.getState()).toMatchObject({ open: true, context: { pathname: '/workspace/customer' } })
    expect(screen.getByRole('dialog', { name: 'Ask Assistant' })).toBeTruthy()
  })

  it('Escape folds the panel to its chip and keeps the record context', async () => {
    await renderPanel()
    act(() => { useAskAssistantStore.getState().openAskAssistant(context) })
    fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' })
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(screen.getByRole('button', { name: 'Open Ask Assistant' })).toBeTruthy()
    expect(useAskAssistantStore.getState()).toMatchObject({ open: true, minimised: true, context })
  })
})

describe('Ask Assistant thread', () => {
  it.each([
    { path: '/workspace/insights', insights: true, want: 'Ask about your numbers' },
    { path: '/workspace/insights/explore', insights: true, want: 'Ask about your numbers' },
    { path: '/workspace/insights', insights: false, want: 'Ask Assistant to find, draft or do something' },
    { path: '/workspace/insights/explore', insights: false, want: 'Ask Assistant to find, draft or do something' },
    { path: '/workspace/customer', insights: true, want: 'Ask Assistant to find, draft or do something' },
  ])('the composer on $path with insights $insights reads "$want"', async ({ path, insights, want }) => {
    vi.mocked(fetchNavigation).mockResolvedValue({ insights } as NavigationConfig)
    await renderPanel()
    act(() => { useAskAssistantStore.getState().openAskAssistant({ pathname: path }) })
    const textbox = await screen.findByRole('textbox', { name: 'Ask Assistant' })
    await waitFor(() => { expect(textbox).toHaveProperty('placeholder', want) })
  })

  it('restores the transcript for the current context', async () => {
    vi.mocked(fetchAIChatConversation).mockResolvedValue({ messages: [{ role: 'user', content: 'Who owes most?' }, { role: 'assistant', content: 'Grace owes **KES 3,450**.' }] })
    await renderPanel()
    act(() => { useAskAssistantStore.getState().openAskAssistant(context) })
    expect(await screen.findByText('Who owes most?')).toBeTruthy()
    expect(screen.getByText('KES 3,450')).toBeTruthy()
    expect(fetchAIChatConversation).toHaveBeenCalledWith({ pathname: '/workspace/customer', doctype: 'Customer', documentName: 'C-1' })
  })

  it('sends a turn with the context, shows the reply and the past-tense result', async () => {
    vi.mocked(sendAIChatMessage).mockResolvedValue({ reply: 'Listed 3 customers.', action: 'listed 3 customers' })
    await renderPanel()
    act(() => { useAskAssistantStore.getState().openAskAssistant(context) })
    fireEvent.change(screen.getByRole('textbox', { name: 'Ask Assistant' }), { target: { value: 'List them' } })
    fireEvent.click(screen.getByRole('button', { name: 'Send' }))
    expect(await screen.findByText('Listed 3 customers.')).toBeTruthy()
    expect(screen.getByText('listed 3 customers')).toBeTruthy()
    expect(sendAIChatMessage).toHaveBeenCalledWith('List them', { pathname: '/workspace/customer', doctype: 'Customer', documentName: 'C-1' }, expect.objectContaining({ runId: expect.any(String), signal: expect.any(AbortSignal) }))
  })

  it('Stop cancels the run on the Engine and says Stopped', async () => {
    let signal: AbortSignal | undefined
    vi.mocked(sendAIChatMessage).mockImplementation((_text, _context, options) => {
      signal = options?.signal
      return new Promise((_resolve, reject) => signal?.addEventListener('abort', () => { reject(new DOMException('aborted', 'AbortError')) }))
    })
    await renderPanel()
    act(() => { useAskAssistantStore.getState().openAskAssistant(context) })
    fireEvent.change(screen.getByRole('textbox', { name: 'Ask Assistant' }), { target: { value: 'Draft a reminder' } })
    fireEvent.click(screen.getByRole('button', { name: 'Send' }))
    fireEvent.click(await screen.findByRole('button', { name: 'Stop' }))
    expect(signal?.aborted).toBe(true)
    expect(await screen.findByText('Stopped.')).toBeTruthy()
    expect(cancelAIRun).toHaveBeenCalledWith(vi.mocked(sendAIChatMessage).mock.calls[0]?.[2]?.runId)
  })

  it('Stop on an Engine that cannot cancel says the request may still finish', async () => {
    let signal: AbortSignal | undefined
    vi.mocked(sendAIChatMessage).mockImplementation((_text, _context, options) => {
      signal = options?.signal
      return new Promise((_resolve, reject) => signal?.addEventListener('abort', () => { reject(new DOMException('aborted', 'AbortError')) }))
    })
    vi.mocked(cancelAIRun).mockRejectedValue(new UndakitApiError('Not found', 'ai_run.not_found', 404))
    await renderPanel()
    act(() => { useAskAssistantStore.getState().openAskAssistant(context) })
    fireEvent.change(screen.getByRole('textbox', { name: 'Ask Assistant' }), { target: { value: 'Draft a reminder' } })
    fireEvent.click(screen.getByRole('button', { name: 'Send' }))
    fireEvent.click(await screen.findByRole('button', { name: 'Stop' }))
    expect(signal?.aborted).toBe(true)
    expect(await screen.findByText(/may still finish on the server/)).toBeTruthy()
  })

  it('shows a provider failure with a link to secrets', async () => {
    vi.mocked(sendAIChatMessage).mockRejectedValue(new UndakitApiError('Add a provider key first.', 'ai.provider_not_configured', 503))
    await renderPanel()
    act(() => { useAskAssistantStore.getState().openAskAssistant(context) })
    fireEvent.change(screen.getByRole('textbox', { name: 'Ask Assistant' }), { target: { value: 'Hello' } })
    fireEvent.click(screen.getByRole('button', { name: 'Send' }))
    const alert = await screen.findByRole('alert')
    expect(alert.textContent).toContain('Add a provider key first.')
    expect(screen.getByRole('link', { name: 'Configure a provider' })).toBeTruthy()
  })

  it('the composer cannot send while offline and says so', async () => {
    await renderPanel()
    act(() => { useAskAssistantStore.getState().openAskAssistant(context) })
    Object.defineProperty(navigator, 'onLine', { configurable: true, value: false })
    act(() => { window.dispatchEvent(new Event('offline')) })
    expect(screen.getByRole('textbox', { name: 'Ask Assistant' }).hasAttribute('disabled')).toBe(true)
    expect(screen.getByRole('button', { name: 'Send' }).hasAttribute('disabled')).toBe(true)
    expect(screen.getByText(/can.t send requests until you.re back online/)).toBeTruthy()
    expect(sendAIChatMessage).not.toHaveBeenCalled()
  })

  it('lists approvals and grants one', async () => {
    vi.mocked(fetchAiApprovals).mockResolvedValue([{
      id: 'appr-1', operation_id: 'op', actor_principal_id: 'u', actor_principal_type: 'user', tool_name: 'customer_update',
      state: 'pending_approval', target_fingerprint: '', argument_hash: '', record_version: 1, requested_at: '2026-11-17T10:00:00Z',
      expires_at: '2026-11-18T10:00:00Z', granted_at: '', granted_by: '', auth_session_id: '',
    }])
    vi.mocked(grantAiApproval).mockResolvedValue({} as never)
    await renderPanel()
    act(() => { useAskAssistantStore.getState().openAskAssistant(context) })
    expect((await screen.findAllByText('Waiting for your approval')).length).toBeGreaterThan(0)
    expect(screen.getByText('Ask first')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Approve' }))
    await waitFor(() => { expect(grantAiApproval).toHaveBeenCalledWith('appr-1') })
  })
})
