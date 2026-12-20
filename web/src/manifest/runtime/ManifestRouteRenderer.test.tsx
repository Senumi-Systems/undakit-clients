// @vitest-environment jsdom
import { cleanup, render as renderDom, screen } from '@testing-library/react'
import { renderToStaticMarkup } from 'react-dom/server'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { PageManifest } from '@/manifest/schema/page'

vi.mock('../../lib/page-runtime', () => ({
  usePageManifest: vi.fn(),
}))

vi.mock('@tanstack/react-router', () => ({
  useSearch: () => ({}),
  useNavigate: () => vi.fn(),
}))

vi.mock('@/lib/api/page-manifests', () => ({
  fetchPageManifests: vi.fn(async () => []),
  executeViewAction: vi.fn(),
}))

vi.mock('@/components/layout/Breadcrumbs', () => ({
  Breadcrumbs: ({ items }: { items: Array<{ label: string }> }) => (
    <nav aria-label="Breadcrumbs">{items.map((item) => item.label).join(' / ')}</nav>
  ),
}))

vi.mock('./ManifestRenderer', () => ({
  ManifestRenderer: ({ manifest }: { manifest: PageManifest }) => (
    <div data-testid="manifest-renderer">{manifest.metadata.name}</div>
  ),
}))

vi.mock('@/components/ui/skeleton', () => ({
  Skeleton: ({ className }: { className?: string }) => <div data-testid="skeleton" className={className} />,
}))

const { usePageManifest } = await import('../../lib/page-runtime')
const { ManifestRouteRenderer } = await import('./ManifestRouteRenderer')
const { useRegisterScreenShown } = await import('@/lib/register-chrome')

function ShellChromeProbe() {
  return <output>{useRegisterScreenShown() ? 'chrome hidden' : 'chrome shown'}</output>
}

function manifest(overrides: Partial<PageManifest> = {}): PageManifest {
  const base: PageManifest = {
    apiVersion: 'ui.undakit.dev/v1',
    kind: 'Page',
    metadata: {
      name: 'sales-orders',
      version: '1.0.0',
      package: 'tenant.ops',
      status: 'active',
    },
    spec: {
      route: '/sales-orders',
      runtime: '>=2.0.0 <3.0.0',
      permissions: [],
      capabilities: ['tables'],
      offline: 'read_only',
      resources: [
        { id: 'orders', query: 'document.list', params: { doctype: 'Sales Order' } },
      ],
      actions: [],
      layout: {
        type: 'single',
        columns: 12,
        children: [
          {
            id: 'orders_table',
            component: 'record_table',
            version: 1,
            region: 'main',
            position: 0,
            props: { title: 'Orders', desktop_columns: ['name', 'status'] },
            data: 'orders.data',
            required_capabilities: ['tables'],
          },
          {
            id: 'sales_totals',
            component: 'metric_card',
            version: 1,
            region: 'main',
            position: 1,
            props: { title: 'Sales total' },
            data: 'orders.data',
            required_capabilities: ['dashboard'],
          },
        ],
      },
    },
  }

  return {
    ...base,
    ...overrides,
    metadata: { ...base.metadata, ...overrides.metadata },
    spec: { ...base.spec, ...overrides.spec },
  }
}

function render(route: string, module = 'Sales') {
  const client = new QueryClient()
  client.setQueryData(['page-manifests'], [{
    name: 'sales-orders',
    route: '/sales-orders',
    layout: 'single',
    label: 'Sales orders',
    module,
    status: 'active',
  }])
  return renderToStaticMarkup(
    <QueryClientProvider client={client}>
      <ManifestRouteRenderer route={route} />
    </QueryClientProvider>,
  )
}

describe('ManifestRouteRenderer', () => {
  afterEach(cleanup)
  it.each([
    ['register', true],
    ['single', false],
  ])('tells the shell to drop its chrome only for a %s layout', (layout, hidden) => {
    vi.mocked(usePageManifest).mockReturnValue({
      data: manifest({ spec: { layout: { type: layout, columns: 12, children: [] } } } as any),
      isLoading: false,
      isError: false,
      error: null,
    } as any)
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })

    renderDom(
      <QueryClientProvider client={client}>
        <ManifestRouteRenderer route="/sales-orders" />
        <ShellChromeProbe />
      </QueryClientProvider>,
    )

    expect(screen.getByText(hidden ? 'chrome hidden' : 'chrome shown')).toBeTruthy()
  })

  it('leaves the workspace page header out of a register, which draws its own', () => {
    vi.mocked(usePageManifest).mockReturnValue({
      data: manifest({ spec: { layout: { type: 'register', columns: 12, children: [] } } } as any),
      isLoading: false,
      isError: false,
      error: null,
    } as any)

    const markup = render('/sales-orders')

    expect(markup).toContain('data-testid="manifest-renderer"')
    expect(markup).not.toContain('aria-label="Breadcrumbs"')
    expect(markup).not.toContain('undakit-page-header')
  })

  it('renders an active manifest route when the builder output is valid', () => {
    vi.mocked(usePageManifest).mockReturnValue({
      data: manifest(),
      isLoading: false,
      isError: false,
      error: null,
    } as any)

    const markup = render('/sales-orders')

    expect(markup).toContain('sales-orders')
    expect(markup).toContain('data-testid="manifest-renderer"')
    expect(markup).toContain('data-page-width="full"')
    expect(markup).toContain('<nav aria-label="Breadcrumbs">Sales / Sales Orders</nav>')
    expect(markup).not.toContain('tenant.ops')
  })

  it('turns internal module identifiers into readable breadcrumb labels', () => {
    vi.mocked(usePageManifest).mockReturnValue({
      data: manifest(),
      isLoading: false,
      isError: false,
      error: null,
    } as any)

    const markup = render('/sales-orders', 'tenant.point-of-sale')

    expect(markup).toContain('<nav aria-label="Breadcrumbs">Point of Sale / Sales Orders</nav>')
    expect(markup).not.toContain('tenant.point-of-sale')
  })

  it('uses concise, distinct breadcrumb labels for the CRM pipeline workspace', () => {
    vi.mocked(usePageManifest).mockReturnValue({
      data: manifest({ metadata: { name: 'CRM and Sales Pipeline Workspace' } as any, spec: { route: '/crm' } as any }),
      isLoading: false,
      isError: false,
      error: null,
    } as any)

    const markup = render('/crm', 'CRM and Sales Pipeline')

    expect(markup).toContain('<nav aria-label="Breadcrumbs">Sales / Pipeline</nav>')
    expect(markup).toContain('CRM and Sales Pipeline Workspace')
  })

  it('fails closed on an invalid manifest before rendering the active route', () => {
    const broken = manifest()
    broken.spec.layout.children[0].data = undefined
    vi.mocked(usePageManifest).mockReturnValue({
      data: broken,
      isLoading: false,
      isError: false,
      error: null,
    } as any)

    const markup = render('/sales-orders')

    expect(markup).toContain('Screen needs attention')
    expect(markup).toContain('record_table needs a data resource binding.')
  })

  it('renders the not-found state when no page manifest is available', () => {
    vi.mocked(usePageManifest).mockReturnValue({
      data: undefined,
      isLoading: false,
      isError: true,
      error: new Error('missing'),
    } as any)

    const markup = render('/missing')

    expect(markup).toContain('Screen not found')
    expect(markup).toContain('missing')
  })
})
