import { afterEach, describe, expect, it, vi } from 'vitest'
import { fetchRequestHistory, fetchRequests, submitRequest } from './requests'

const originalFetch = globalThis.fetch

afterEach(() => {
  globalThis.fetch = originalFetch
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

const requestView = {
  id: '01K7REQUEST00000000000000000', revision: '1', kind: 'task', status: 'pending', requester: 'alice',
  title: 'Review order', message: 'Please review', allowed_responses: [], assignments: [],
  created_at: '2026-10-14T12:00:00Z', updated_at: '2026-10-14T12:00:00Z',
}

describe('request API contracts', () => {
  it('uses the task-only actor-scoped inbox and retains same-origin credentials', async () => {
    vi.stubGlobal('window', { location: { origin: 'http://localhost', pathname: '/s/acme/workspace' } })
    const fetchSpy = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      expect(input).toBeDefined()
      expect(init?.credentials).toBe('same-origin')
      return new Response(JSON.stringify({ data: { items: [requestView] } }), { status: 200 })
    })
    vi.stubGlobal('fetch', fetchSpy)
    const page = await fetchRequests({ view: 'needs_action', limit: 10 })
    expect(page.items[0]?.id).toBe(requestView.id)
    expect(String(fetchSpy.mock.calls[0]?.[0])).toContain('kind=task')
    expect(fetchSpy.mock.calls[0]?.[1]).toMatchObject({ credentials: 'same-origin' })
  })

  it('forwards inbox and history cursors to the paginated request endpoints', async () => {
    vi.stubGlobal('window', { location: { origin: 'http://localhost', pathname: '/s/acme/workspace' } })
    const fetchSpy = vi.fn(async (_input: RequestInfo | URL, _init?: RequestInit) => {
      expect(_input).toBeDefined()
      expect(_init?.credentials).toBe('same-origin')
      return new Response(JSON.stringify({ data: { items: [], next_cursor: 'next' } }), { status: 200 })
    })
    vi.stubGlobal('fetch', fetchSpy)

    await fetchRequests({ view: 'completed', cursor: 'request-cursor-25' })
    await fetchRequestHistory('01K7REQUEST00000000000000000', { limit: 50, cursor: 'history-cursor-50' })

    expect(String(fetchSpy.mock.calls[0]?.[0])).toContain('cursor=request-cursor-25')
    expect(String(fetchSpy.mock.calls[1]?.[0])).toContain('cursor=history-cursor-50')
  })

  it('validates command and response contracts while sending the CSRF token', async () => {
    vi.stubGlobal('window', { location: { origin: 'http://localhost', pathname: '/s/acme/workspace' } })
    vi.stubGlobal('document', { cookie: 'undakit_csrf=test-csrf', getElementById: () => null })
    const fetchSpy = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      expect(input).toBeDefined()
      expect(init?.headers).toBeDefined()
      return new Response(JSON.stringify({ data: requestView }), { status: 201 })
    })
    vi.stubGlobal('fetch', fetchSpy)
    const created = await submitRequest({
      meta: { idempotency_key: 'request-key' }, kind: 'task', title: 'Review order', message: 'Please review',
      assignment: { mode: 'any', assignees: [{ kind: 'user', id: 'bob' }] },
    })
    expect(created.requester).toBe('alice')
    expect(fetchSpy.mock.calls[0]?.[1]).toMatchObject({
      credentials: 'same-origin',
      headers: expect.objectContaining({ 'X-Undakit-CSRF-Token': 'test-csrf' }),
    })
  })

  it('rejects malformed response pages instead of returning unchecked DTOs', async () => {
    vi.stubGlobal('window', { location: { origin: 'http://localhost', pathname: '/s/acme/workspace' } })
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ data: { items: [{ id: 'not-a-request' }] } }), { status: 200 })))
    await expect(fetchRequests()).rejects.toThrow('Invalid Undakit contract: Page<RequestView>')
  })
})
