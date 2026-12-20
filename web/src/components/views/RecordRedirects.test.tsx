// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render } from '@testing-library/react'
import { NewRecordRedirect, RecordOpenRedirect } from './RecordRedirects'

const route = vi.hoisted(() => ({ params: {} as Record<string, string>, search: {} as Record<string, unknown>, configuredForm: { isPending: false, isFetching: false, isError: false, data: null as unknown, refetch: vi.fn() } }))
vi.mock('@tanstack/react-router', () => ({
  useParams: () => route.params,
  useSearch: () => route.search,
  Navigate: ({ to, params, search }: { to: string; params: Record<string, string>; search: Record<string, unknown> }) => (
    <div data-testid="navigate" data-to={to} data-params={JSON.stringify(params)} data-search={JSON.stringify(search)} />
  ),
}))
vi.mock('@tanstack/react-query', () => ({ useQuery: () => route.configuredForm }))
vi.mock('@/lib/api/page-manifests', () => ({ fetchConfiguredScreen: vi.fn() }))
vi.mock('@/manifest/runtime/ManifestRouteRenderer', () => ({
  ManifestRouteRenderer: ({ route: path }: { route: string }) => <div data-testid="configured-form" data-route={path} />,
}))

afterEach(() => cleanup())
beforeEach(() => {
  route.params = { doctype: 'Customers' }
  route.search = {}
  route.configuredForm = { isPending: false, isFetching: false, isError: false, data: null, refetch: vi.fn() }
})

describe('retired record routes redirect into the list panel', () => {
  it('the new-record route opens the list in create mode', () => {
    const { getByTestId } = render(<NewRecordRedirect />)
    expect(navTarget(getByTestId('navigate'))).toEqual({ to: '/workspace/$doctype', params: { doctype: 'Customers' }, search: { new: true } })
  })

  it('opens an exact configured form route instead of redirecting to the list', () => {
    route.params = { doctype: 'service-requests' }
    route.configuredForm = { isPending: false, isFetching: false, isError: false, data: { spec: { route: '/service-requests/new' } }, refetch: vi.fn() }
    const { getByTestId, queryByTestId } = render(<NewRecordRedirect />)
    expect(getByTestId('configured-form').getAttribute('data-route')).toBe('/service-requests/new')
    expect(queryByTestId('navigate')).toBeNull()
  })

  it('waits for configured form discovery before choosing the generic create flow', () => {
    route.configuredForm = { isPending: true, isFetching: true, isError: false, data: null, refetch: vi.fn() }
    const { getByRole, queryByTestId } = render(<NewRecordRedirect />)
    expect(getByRole('status').textContent).toContain('Opening the configured form')
    expect(queryByTestId('navigate')).toBeNull()
  })

  it.each([
    ['a plain record link opens the record in read mode', {}, { record: 'Grace', edit: undefined }],
    ['a record link with ?edit=true opens it in edit mode', { edit: 'true' }, { record: 'Grace', edit: true }],
    ['a malformed edit flag opens read mode', { edit: 'yes' }, { record: 'Grace', edit: undefined }],
  ])('%s', (_name, search, expected) => {
    route.params = { doctype: 'Customers', name: 'Grace' }
    route.search = search
    const { getByTestId, unmount } = render(<RecordOpenRedirect />)
    expect(navTarget(getByTestId('navigate'))).toEqual({ to: '/workspace/$doctype', params: { doctype: 'Customers' }, search: expected })
    unmount()
  })
})

function navTarget(nav: HTMLElement) {
  return {
    to: nav.getAttribute('data-to'),
    params: JSON.parse(nav.getAttribute('data-params') ?? '{}'),
    search: JSON.parse(nav.getAttribute('data-search') ?? '{}'),
  }
}
