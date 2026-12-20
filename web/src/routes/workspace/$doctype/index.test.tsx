// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { navigationQueryKey } from '@/lib/api/system'
import { navigationFor } from '@/components/layout/insights-fixtures'
import { RECORD_CREATE_EVENT } from '@/components/views/record-create'
import { useUIStore } from '@/lib/ui-store'
import { clearAppRoots, stubAppWidth } from '@/test/app-root-width'
import ListPage from './index'

const state = vi.hoisted(() => ({ doctype: 'sell', search: {} as Record<string, unknown> }))

vi.mock('@tanstack/react-router', () => ({
  useParams: () => ({ doctype: state.doctype }),
  useNavigate: () => vi.fn(),
  useSearch: () => state.search,
}))
vi.mock('@/manifest/runtime/ManifestRouteRenderer', () => ({
  ManifestRouteRenderer: ({ route }: { route: string }) => <div>configured screen {route}</div>,
}))
vi.mock('@/components/layout/Breadcrumbs', () => ({ Breadcrumbs: () => <nav /> }))
vi.mock('@/manifest/runtime/ManifestRenderer', () => ({
  ManifestRenderer: ({ onAction, manifest }: { onAction: (id: string, context: Record<string, unknown>) => void; manifest: { spec: { resources: Array<{ params: { filters?: unknown } }> } } }) => (
    <div>record list<button type="button" onClick={() => onAction('search', { value: 'Mw' })}>type search</button>
      <output data-testid="list-filters">{JSON.stringify(manifest.spec.resources[0]?.params.filters ?? [])}</output>
    </div>
  ),
}))
vi.mock('@/lib/page-runtime', () => ({ usePageManifest: () => ({ data: undefined, isFetching: false, isError: false, isSuccess: false }) }))

type Reply = { status: number; body: unknown }
const routes = new Map<string, Reply>()
const requested: string[] = []

const registerManifest = {
  spec: {
    route: '/sell', actions: [{ id: 'checkout' }], resources: [{ id: 'items', query: 'item_search', params: {} }],
    layout: { children: [{ id: 'register', component: 'register_layout', props: {} }] },
  },
}
const saleSchema = { doctype: { name: 'sale', label: 'Sale', module: 'Sales', fields: [{ fieldname: 'total', fieldtype: 'Currency', label: 'Total' }] }, permissions: {} }

function renderPage(admin?: string[]) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  if (admin) client.setQueryData(navigationQueryKey(), navigationFor(admin))
  return render(<QueryClientProvider client={client}><ListPage /></QueryClientProvider>)
}

describe('record list route for non-admin actors', () => {
  beforeEach(() => {
    routes.clear(); requested.length = 0
    routes.set('/api/v1/system/page-manifests', { status: 403, body: { error: { code: 'permission.admin_required', message: 'Administrator role required' } } })
    vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL) => {
      const url = new URL(String(input), 'http://localhost')
      requested.push(url.pathname + url.search)
      const reply = routes.get(url.pathname + url.search) ?? { status: 404, body: { error: 'not found' } }
      return new Response(JSON.stringify(reply.body), { status: reply.status, headers: { 'Content-Type': 'application/json' } })
    }))
  })
  afterEach(() => { cleanup(); vi.unstubAllGlobals() })

  it('renders the register for a Cashier when only the admin manifest list is 403', async () => {
    state.doctype = 'sell'
    routes.set('/api/v1/page-manifests?route=%2Fsell', { status: 200, body: { data: registerManifest } })
    renderPage()
    expect(await screen.findByText('configured screen /sell')).toBeTruthy()
    expect(screen.queryByText(/not found/i)).toBeNull()
    expect(requested.some((path) => path.startsWith('/api/v1/system/doctype/'))).toBe(false)
  })

  it('renders a record list for a Cashier from the schema endpoint', async () => {
    state.doctype = 'sale'
    routes.set('/api/v1/system/doctype/sale', { status: 200, body: { data: saleSchema } })
    renderPage()
    expect(await screen.findByText('record list')).toBeTruthy()
    expect(screen.queryByText(/not found/i)).toBeNull()
  })

  it('keeps the owner path: the manifest list answers and the screen still renders', async () => {
    state.doctype = 'sell'
    routes.set('/api/v1/system/page-manifests', { status: 200, body: { data: [{ name: 'sell', route: '/sell', purpose: 'workflow', status: 'published' }] } })
    routes.set('/api/v1/page-manifests?route=%2Fsell', { status: 200, body: { data: registerManifest } })
    renderPage(['doctypes'])
    expect(await screen.findByText('configured screen /sell')).toBeTruthy()
  })

  it.each([
    ['a Cashier whose navigation says no admin capabilities', [] as string[], 0],
    ['an actor whose navigation has not loaded yet', undefined, 0],
    ['an administrator', ['doctypes'], 1],
  ])('requests the admin-only manifest list for %s', async (_name, admin, expected) => {
    state.doctype = 'sell'
    routes.set('/api/v1/system/page-manifests', { status: expected ? 200 : 403, body: { data: [] } })
    routes.set('/api/v1/page-manifests?route=%2Fsell', { status: 200, body: { data: registerManifest } })
    renderPage(admin)
    expect(await screen.findByText('configured screen /sell')).toBeTruthy()
    await new Promise((resolve) => setTimeout(resolve, 30))
    expect(requested.filter((path) => path === '/api/v1/system/page-manifests')).toHaveLength(expected)
    expect(requested).toContain('/api/v1/page-manifests?route=%2Fsell')
  })

  it('still shows not-found when neither the screen nor the schema exists', async () => {
    state.doctype = 'nope'
    renderPage()
    expect(await screen.findByText(/DocType "nope" not found/)).toBeTruthy()
  })

  it('shows a retryable error, not not-found, when the by-route lookup fails with 500', async () => {
    state.doctype = 'sell'
    routes.set('/api/v1/page-manifests?route=%2Fsell', { status: 500, body: { error: 'boom' } })
    renderPage()
    expect(await screen.findByRole('alert')).toBeTruthy()
    expect(screen.queryByText(/not found/i)).toBeNull()
    routes.set('/api/v1/page-manifests?route=%2Fsell', { status: 200, body: { data: registerManifest } })
    fireEvent.click(screen.getByRole('button', { name: 'Retry' }))
    await waitFor(() => expect(screen.getByText('configured screen /sell')).toBeTruthy())
  })

  it('probes a route with no configured screen once per session, not on every visit', async () => {
    state.doctype = 'sale'
    routes.set('/api/v1/system/doctype/sale', { status: 200, body: { data: saleSchema } })
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    const probes = () => requested.filter((path) => path === '/api/v1/page-manifests?route=%2Fsale')
    for (let visit = 0; visit < 3; visit++) {
      const view = render(<QueryClientProvider client={client}><ListPage /></QueryClientProvider>)
      expect(await screen.findByText('record list')).toBeTruthy()
      view.unmount()
    }
    expect(probes()).toHaveLength(1)
  })

  it('probes again after the configured screens change', async () => {
    state.doctype = 'sale'
    routes.set('/api/v1/system/doctype/sale', { status: 200, body: { data: saleSchema } })
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    render(<QueryClientProvider client={client}><ListPage /></QueryClientProvider>)
    expect(await screen.findByText('record list')).toBeTruthy()
    routes.set('/api/v1/page-manifests?route=%2Fsale', { status: 200, body: { data: { ...registerManifest, spec: { ...registerManifest.spec, route: '/sale' } } } })
    await client.invalidateQueries({ queryKey: ['configured-screen'] })
    expect(await screen.findByText('configured screen /sale')).toBeTruthy()
  })
})

describe('list header', () => {
  const countReply = { data: [], meta: { doctype: 'Sale', total: 12 } }
  function stubApi(create: boolean) {
    const replies = new Map<string, unknown>([
      // As in the packs: the URL carries the resource name, the DocType name differs.
      ['/api/v1/system/doctype/sale', { data: { doctype: { ...saleSchema.doctype, name: 'Sale', resource_name: 'sale' }, permissions: { create } } }],
      ['/api/v1/resource/Sale?limit=1&offset=0', countReply],
    ])
    vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL) => {
      const url = new URL(String(input), 'http://localhost')
      const body = replies.get(url.pathname + url.search)
      return new Response(JSON.stringify(body ?? { error: 'not found' }), { status: body ? 200 : 404, headers: { 'Content-Type': 'application/json' } })
    }))
  }
  const received: unknown[] = []
  const onCreate = (event: Event) => { received.push((event as CustomEvent).detail) }

  beforeEach(() => {
    state.doctype = 'sale'
    received.length = 0
    // The open list reports its match count; the mocked list does not, so the test stands in for it.
    useUIStore.setState({ listMatches: { Sale: 12 } })
    window.addEventListener(RECORD_CREATE_EVENT, onCreate)
  })
  afterEach(() => {
    cleanup()
    vi.unstubAllGlobals()
    window.removeEventListener(RECORD_CREATE_EVENT, onCreate)
  })

  it.each([
    ['can create: the header shows the count and the New button', true, true],
    ['cannot create: the count stays and no New button', false, false],
  ])('%s', async (_name, create, buttonShown) => {
    stubApi(create)
    renderPage()
    expect(await screen.findByText('12 records')).toBeTruthy()
    expect(screen.getByRole('heading', { name: 'Sale' })).toBeTruthy()
    expect(Boolean(screen.queryByRole('button', { name: 'New sale' }))).toBe(buttonShown)
  })

  it('a filter the table saved under the DocType name narrows the list the URL resource name opens', async () => {
    useUIStore.setState({ filterStates: { Sale: { match: 'all', rules: [{ field: 'total', kind: 'num', op: 'gt', value: '5', money: true }] } } })
    try {
      stubApi(true)
      renderPage()
      await waitFor(() => expect(screen.getByTestId('list-filters').textContent).toBe(JSON.stringify([['total', '>', 5]])))
    } finally {
      useUIStore.setState({ filterStates: {} })
    }
  })

  it('the New button asks the table for a new record', async () => {
    stubApi(true)
    renderPage()
    fireEvent.click(await screen.findByRole('button', { name: 'New sale' }))
    expect(received).toEqual([{ doctype: 'Sale' }])
  })

  it.each([
    ['N outside a field starts a new record', 'window', { key: 'n' }, [{ doctype: 'Sale' }]],
    ['uppercase N with Shift is still N', 'window', { key: 'N', shiftKey: true }, []],
    ['Ctrl+N is left to the browser', 'window', { key: 'n', ctrlKey: true }, []],
    ['N typed in a field is text', 'input', { key: 'n' }, []],
  ])('%s', async (_name, where, init, expected) => {
    stubApi(true)
    renderPage()
    await screen.findByText('12 records')
    const input = document.createElement('input')
    document.body.appendChild(input)
    fireEvent.keyDown(where === 'input' ? input : window, init)
    input.remove()
    expect(received).toEqual(expected)
  })
})

describe('list header count while narrowed', () => {
  // Filtered or searched list queries answer 4 of the 12 records.
  function stubNarrowed() {
    vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL) => {
      const url = new URL(String(input), 'http://localhost')
      if (url.pathname === '/api/v1/system/doctype/sale') return new Response(JSON.stringify({ data: { ...saleSchema, permissions: { create: true } } }), { status: 200, headers: { 'Content-Type': 'application/json' } })
      if (url.pathname !== '/api/v1/resource/sale') return new Response(JSON.stringify({ error: 'not found' }), { status: 404, headers: { 'Content-Type': 'application/json' } })
      const narrowed = url.searchParams.has('filters') || url.searchParams.has('search')
      return new Response(JSON.stringify({ data: [], meta: { doctype: 'sale', total: narrowed ? 4 : 12 } }), { status: 200, headers: { 'Content-Type': 'application/json' } })
    }))
  }

  beforeEach(() => {
    state.doctype = 'sale'
    useUIStore.setState({ filterStates: {}, listMatches: {} })
  })
  afterEach(() => {
    cleanup()
    vi.unstubAllGlobals()
  })

  it('reads "records" with no filter or search', async () => {
    useUIStore.setState({ listMatches: { sale: 12 } })
    stubNarrowed()
    renderPage()
    expect(await screen.findByText('12 records')).toBeTruthy()
  })

  it('reads "shown of total" while a filter narrows the list', async () => {
    useUIStore.setState({ filterStates: { sale: { match: 'all', rules: [{ field: 'total', kind: 'num', op: 'gt', value: '100' }] } }, listMatches: { sale: 4 } })
    stubNarrowed()
    renderPage()
    expect(await screen.findByText('4 of 12')).toBeTruthy()
  })

  it('reads "shown of total" while a search is typed', async () => {
    useUIStore.setState({ listMatches: { sale: 12 } })
    stubNarrowed()
    renderPage()
    await screen.findByText('12 records')
    useUIStore.setState({ listMatches: { sale: 4 } })
    fireEvent.click(screen.getByRole('button', { name: 'type search' }))
    expect(await screen.findByText('4 of 12')).toBeTruthy()
  })
})

describe('record panel URL state on the list route', () => {
  beforeEach(() => {
    state.doctype = 'sale'
    state.search = {}
    routes.clear()
    routes.set('/api/v1/system/doctype/sale', { status: 200, body: { data: saleSchema } })
    vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL) => {
      const url = new URL(String(input), 'http://localhost')
      const reply = routes.get(url.pathname + url.search) ?? { status: 404, body: { error: 'not found' } }
      return new Response(JSON.stringify(reply.body), { status: reply.status, headers: { 'Content-Type': 'application/json' } })
    }))
  })
  afterEach(() => { cleanup(); vi.unstubAllGlobals(); clearAppRoots(); state.search = {} })

  function stubWidth(width: number) {
    stubAppWidth(width)
  }

  it('reserves the panel column on the list page at 1440px with a record open', async () => {
    stubWidth(1440)
    state.search = { record: 'S-0425' }
    const { container } = renderPage()
    expect(await screen.findByText('record list')).toBeTruthy()
    expect(container.querySelector('.undakit-page-frame--record-split')).not.toBeNull()
  })

  it('keeps the list full width at 1100px, where the panel overlays it', async () => {
    stubWidth(1100)
    state.search = { record: 'S-0425' }
    const { container } = renderPage()
    expect(await screen.findByText('record list')).toBeTruthy()
    expect(container.querySelector('.undakit-page-frame--record-split')).toBeNull()
  })

  it('ignores a malformed record param and keeps the list full width', async () => {
    stubWidth(1440)
    state.search = { record: '' }
    const { container } = renderPage()
    expect(await screen.findByText('record list')).toBeTruthy()
    expect(container.querySelector('.undakit-page-frame--record-split')).toBeNull()
  })
})
