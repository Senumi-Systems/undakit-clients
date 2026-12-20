import { renderToStaticMarkup } from 'react-dom/server'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const useQueryMock = vi.hoisted(() => vi.fn())

vi.mock('@tanstack/react-query', () => ({ useQuery: useQueryMock, useQueryClient: () => ({ invalidateQueries: vi.fn() }) }))
vi.mock('@tanstack/react-router', () => ({ useNavigate: () => vi.fn() }))
vi.mock('@/lib/api/system', () => ({ fetchNavigation: vi.fn(), navigationQueryKey: () => ['navigation'] }))

import RequestsInboxPage from './index'

describe('request inbox controls', () => {
  beforeEach(() => {
    useQueryMock.mockReset()
    useQueryMock
      .mockReturnValueOnce({ data: { supported_capabilities: ['requests.inbox.v2'], user: { name: 'alice' } } })
      .mockReturnValueOnce({ isLoading: false, isError: false, data: { items: [] } })
  })

  it('exposes inbox views as a keyboard-friendly group of ordinary buttons', () => {
    const markup = renderToStaticMarkup(<RequestsInboxPage />)
    expect(markup).toContain('role="group" aria-label="Approval views"')
    expect(markup).not.toContain('role="tablist"')
    expect(markup).not.toContain('role="tab"')
    expect(markup).toContain('aria-pressed="true"')
    expect(markup).toContain('aria-pressed="false"')
    expect(markup).toContain('>Needs action</button>')
    expect(markup).toContain('>Completed</button>')
  })

  it('exposes cursor-backed page controls when more requests are available', () => {
    useQueryMock.mockReset()
    useQueryMock
      .mockReturnValueOnce({ data: { supported_capabilities: ['requests.inbox.v2'], user: { name: 'alice' } } })
      .mockReturnValueOnce({ isLoading: false, isError: false, data: { items: [], next_cursor: 'request-cursor-25' } })

    const markup = renderToStaticMarkup(<RequestsInboxPage />)

    expect(markup).toContain('aria-label="Approval pages"')
    expect(markup).toContain('>Previous page</button>')
    expect(markup).toContain('>Next page</button>')
    expect(markup).toMatch(/disabled=""[^>]*>Previous page/)
    expect(markup).not.toMatch(/disabled=""[^>]*>Next page/)
  })

  it('offers Approvals first and Tasks as one segmented control, Approvals selected', () => {
    const markup = renderToStaticMarkup(<RequestsInboxPage />)
    expect(markup).toContain('role="radiogroup" aria-label="Request kind"')
    expect(markup.indexOf('>Approvals</button>')).toBeLessThan(markup.indexOf('>Tasks</button>'))
    expect(markup).toMatch(/aria-checked="true"[^>]*>Approvals<\/button>/)
    expect(markup).toMatch(/aria-checked="false"[^>]*>Tasks<\/button>/)
  })

  it('shows the done state with a zero count when nothing waits', () => {
    const markup = renderToStaticMarkup(<RequestsInboxPage />)
    expect(markup).toContain('0 waiting')
    expect(markup).toContain('Nothing waiting for you')
    expect(markup).toContain('New requests show here and in the sidebar count.')
  })

  it('draws each waiting request with Reject before Approve and its requester', () => {
    useQueryMock.mockReset()
    useQueryMock
      .mockReturnValueOnce({ data: { supported_capabilities: ['requests.inbox.v2'], user: { name: 'alice' } } })
      .mockReturnValueOnce({ isLoading: false, isError: false, data: { items: [approval('REQ-1', 'Credit limit raise')] } })

    const markup = renderToStaticMarkup(<RequestsInboxPage />)

    expect(markup).toContain('1 waiting')
    expect(markup).toContain('Credit limit raise')
    expect(markup).toContain('Joseph (joseph.kariuki)')
    expect(markup.indexOf('>Reject')).toBeLessThan(markup.indexOf('>Approve'))
  })
})

function approval(id: string, title: string) {
  return {
    id,
    title,
    message: 'DSC-0007 by Joseph Kariuki.',
    requester: 'joseph.kariuki',
    revision: '1',
    created_at: '2026-11-16T08:05:00.000Z',
    updated_at: '2026-11-16T08:05:00.000Z',
    status: 'pending',
    kind: 'approval',
    allowed_responses: ['approve', 'reject'],
    assignments: [{ id: 'ASG-1', stage: 1, status: 'pending', allowed_responses: ['approve', 'reject'], assignee: { id: 'alice', kind: 'user' } }],
  }
}
