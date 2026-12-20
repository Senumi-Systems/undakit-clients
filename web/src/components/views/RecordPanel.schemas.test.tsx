// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { RecordPanel } from './RecordPanel'

vi.mock('@tanstack/react-router', () => ({
  useParams: () => ({ doctype: 'Sale', name: 'SALE-1' }),
  useNavigate: () => vi.fn(),
  useSearch: () => ({}),
}))
vi.mock('@/components/layout/Breadcrumbs', () => ({ Breadcrumbs: () => <nav /> }))
vi.mock('@/lib/site-settings', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/site-settings')>()),
  useSiteSettings: () => ({ data: { currency: 'KES' } }),
}))

const tables = [
  { fieldname: 'items', fieldtype: 'Table', label: 'Items', options: 'Sale Item' },
  { fieldname: 'payments', fieldtype: 'Table', label: 'Payments', options: 'Sale Payment' },
]
const saleSchema = (owner?: string) => ({ doctype: { name: 'Sale', label: 'Sale', module: 'POS', module_owner_id: owner, module_access: owner ? 'owned' : undefined, fields: [{ fieldname: 'total', fieldtype: 'Currency', label: 'Total' }, ...tables] }, permissions: { write: true } })

const requested: string[] = []
function stubEngine(owner: string | undefined, childStatus: number) {
  vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL) => {
    const url = new URL(String(input), 'http://localhost')
    requested.push(decodeURIComponent(url.pathname))
    if (url.pathname.endsWith('/doctype/Sale')) return Response.json({ data: saleSchema(owner) })
    if (url.pathname.includes('/doctype/Sale%20')) return Response.json(childStatus === 200 ? { data: { doctype: { name: 'child', fields: [] }, permissions: {} } } : { error: { code: 'permission.denied', message: 'Token cannot inspect this DocType' } }, { status: childStatus })
    return Response.json({ error: 'not found' }, { status: 404 })
  }))
}
const childRequests = () => requested.filter((path) => /\/doctype\/Sale (Item|Payment)$/.test(path))
function renderPage() {
  // The app default of one retry is what doubled the calls.
  render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: 1, retryDelay: 1 } } })}><RecordPanel doctype="Sale" name="SALE-1" index={0} total={1} onPrevious={vi.fn()} onNext={vi.fn()} onClose={vi.fn()} /></QueryClientProvider>)
}

describe('record panel DocType schema requests', () => {
  beforeEach(() => { requested.length = 0 })
  afterEach(() => { cleanup(); vi.unstubAllGlobals() })

  it('asks for no child DocType schema when the published page owns the record', async () => {
    stubEngine('pos.core', 403)
    renderPage()
    await new Promise((resolve) => setTimeout(resolve, 50))
    expect(childRequests()).toEqual([])
  })

  it('asks once per child DocType for an unowned record', async () => {
    stubEngine(undefined, 200)
    renderPage()
    await waitFor(() => expect(childRequests().sort()).toEqual(['/api/v1/system/doctype/Sale Item', '/api/v1/system/doctype/Sale Payment']))
  })

  it('does not retry a child schema the actor may not inspect', async () => {
    stubEngine(undefined, 403)
    renderPage()
    await waitFor(() => expect(childRequests().length).toBe(2))
    await new Promise((resolve) => setTimeout(resolve, 60))
    expect(childRequests().length).toBe(2)
  })
})
