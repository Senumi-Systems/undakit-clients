import { renderToStaticMarkup } from 'react-dom/server'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const useQueryMock = vi.hoisted(() => vi.fn())
const invalidateQueriesMock = vi.hoisted(() => vi.fn())

vi.mock('@tanstack/react-query', () => ({
  useQuery: useQueryMock,
  useQueryClient: () => ({ invalidateQueries: invalidateQueriesMock }),
}))
vi.mock('@tanstack/react-router', () => ({
  useNavigate: () => vi.fn(),
  useParams: () => ({ id: 'req-1' }),
}))
vi.mock('@/lib/api/system', () => ({ fetchNavigation: vi.fn(), navigationQueryKey: () => ['navigation'] }))
vi.mock('@/lib/api/requests', () => ({
  fetchRequest: vi.fn(),
  fetchRequestHistory: vi.fn(),
  idempotencyKey: () => 'stable-key',
  markRequestRead: vi.fn(),
  respondToRequest: vi.fn(),
}))

import RequestDetailPage from './$id'

const pendingRequest = {
  id: 'req-1',
  kind: 'task',
  title: 'Close the register',
  message: 'Confirm the till is balanced.',
  status: 'pending',
  requester: 'admin',
  revision: 4,
  allowed_responses: ['complete', 'return_for_changes'],
  assignments: [{
    id: 'assignment-1',
    assignee: { id: 'bob' },
    status: 'pending',
    allowed_responses: ['complete', 'return_for_changes'],
  }],
}

function mockQueries(requestData: unknown, available = true, historyData: unknown = { items: [] }) {
  useQueryMock
    .mockReturnValueOnce({ data: { supported_capabilities: available ? ['requests.inbox.v2'] : [], user: { name: 'bob' } } })
    .mockReturnValueOnce({ data: requestData, isLoading: false, isError: false, refetch: vi.fn() })
    .mockReturnValueOnce({ data: historyData, isLoading: false, isError: false, refetch: vi.fn() })
}

describe('request detail authorization states', () => {
  beforeEach(() => {
    useQueryMock.mockReset()
    invalidateQueriesMock.mockReset()
  })

  it('renders only responses supplied for the current assignment', () => {
    mockQueries(pendingRequest)

    const markup = renderToStaticMarkup(<RequestDetailPage />)

    expect(markup).toContain('Complete task')
    expect(markup).toContain('Return for changes')
    expect(markup).not.toContain('Approve')
    expect(markup).toContain('Responses are checked against the current assignment and request revision.')
  })

  it('presents a workflow-created request without Engine service labels', () => {
    mockQueries({ ...pendingRequest, requester: 'undakit-workflow-runtime' })
    const markup = renderToStaticMarkup(<RequestDetailPage />)
    expect(markup).toContain('Task · req-1')
    expect(markup).toContain('Requested by <span class="font-medium text-foreground">Undakit automation</span>')
    expect(markup).not.toContain('Direct task')
    expect(markup).not.toContain('undakit-workflow-runtime')
  })

  it('shows the stale terminal state without response controls', () => {
    mockQueries({ ...pendingRequest, status: 'stale', allowed_responses: [], assignments: [] })

    const markup = renderToStaticMarkup(<RequestDetailPage />)

    expect(markup).toContain('This request is stale and can no longer be completed.')
    expect(markup).not.toContain('Complete task')
    expect(markup).not.toContain('Return for changes')
  })

  it('does not render request data when the Engine lacks the inbox capability', () => {
    mockQueries(pendingRequest, false)

    const markup = renderToStaticMarkup(<RequestDetailPage />)

    expect(markup).toContain('The request inbox is not enabled for this tenant.')
    expect(markup).not.toContain('Close the register')
  })

  it('exposes cursor-backed assignment history pages', () => {
    mockQueries(pendingRequest, true, { items: [], next_cursor: 'history-cursor-50' })

    const markup = renderToStaticMarkup(<RequestDetailPage />)

    expect(markup).toContain('aria-label="Assignment history pages"')
    expect(markup).toMatch(/disabled=""[^>]*>Earlier history/)
    expect(markup).not.toMatch(/disabled=""[^>]*>Later history/)
  })
})
