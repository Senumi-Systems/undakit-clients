import { renderToStaticMarkup } from 'react-dom/server'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const useQueryMock = vi.hoisted(() => vi.fn())
const fetchRequestsMock = vi.hoisted(() => vi.fn())

vi.mock('@tanstack/react-query', () => ({ useQuery: useQueryMock }))
vi.mock('@tanstack/react-router', () => ({ useNavigate: () => vi.fn() }))
vi.mock('@/lib/api/requests', () => ({ fetchRequests: fetchRequestsMock }))

import { TaskRequests } from './TaskRequests'

describe('TaskRequests', () => {
  beforeEach(() => {
    useQueryMock.mockReset()
    fetchRequestsMock.mockReset()
  })

  it('loads only kind=task requests for the Needs action view', async () => {
    useQueryMock.mockReturnValueOnce({ isLoading: false, isError: false, data: { items: [] } })
    renderToStaticMarkup(<TaskRequests actor="alice" />)
    const options = useQueryMock.mock.calls[0][0]
    expect(options.queryKey).toContain('task')
    await options.queryFn()
    expect(fetchRequestsMock).toHaveBeenCalledWith({ view: 'needs_action', kind: 'task', limit: 25, cursor: undefined })
  })

  it('lists each task with its title, requester and an Open request action', () => {
    useQueryMock.mockReturnValueOnce({ isLoading: false, isError: false, data: { items: [task('REQ-9', 'Restock the till')] } })
    const markup = renderToStaticMarkup(<TaskRequests actor="alice" />)
    expect(markup).toContain('Restock the till')
    expect(markup).toContain('From joseph.kariuki')
    expect(markup).toContain('Needs your action')
    expect(markup).toContain('Open request')
    expect(markup).toContain('>Needs action</button>')
  })

  it('uses a staff-facing label for workflow-created tasks', () => {
    useQueryMock.mockReturnValueOnce({ isLoading: false, isError: false, data: { items: [{ ...task('REQ-10', 'Work on request'), requester: 'undakit-workflow-runtime' }] } })
    const markup = renderToStaticMarkup(<TaskRequests actor="alice" />)
    expect(markup).toContain('From Undakit automation')
    expect(markup).not.toContain('undakit-workflow-runtime')
  })
})

function task(id: string, title: string) {
  return {
    id,
    title,
    message: 'Count the drawer.',
    requester: 'joseph.kariuki',
    revision: '1',
    created_at: '2026-11-16T08:05:00.000Z',
    updated_at: '2026-11-16T08:05:00.000Z',
    status: 'pending',
    kind: 'task',
    allowed_responses: ['complete'],
    assignments: [],
  }
}
