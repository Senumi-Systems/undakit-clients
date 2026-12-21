import { renderToStaticMarkup } from 'react-dom/server'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { describe, expect, it, vi } from 'vitest'
import type React from 'react'
import type { PageManifest } from '@/manifest/schema/page'
import { createSimulatedResourceState, ManifestRenderer } from './ManifestRenderer'

vi.mock('../../components/views/registry', () => ({
  resolveComponentEntry: (component: string) => {
    if (component === 'not_registered') return undefined
    return {
      component: ({ children, config, data }: { children?: React.ReactNode; config: { label?: string }; data?: unknown }) => (
        <div aria-label={config.label || 'Orders'}>{data ? JSON.stringify(data) : null}{children}</div>
      ),
    }
  },
  UnsupportedComponent: ({ config }: { config: { type?: string } }) => (
    <div>Unsupported component type: {config.type}</div>
  ),
}))

function manifest(overrides: Partial<PageManifest> = {}): PageManifest {
  const base: PageManifest = {
    apiVersion: 'ui.undakit.dev/v1',
    kind: 'Page',
    metadata: {
      name: 'orders',
      version: '1.0.0',
      package: 'tenant.ops',
      status: 'draft',
    },
    spec: {
      route: '/orders',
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

function renderManifest(
  page: PageManifest,
  mode: 'editor' | 'preview' | 'runtime' = 'preview',
  resourceKind: Parameters<typeof createSimulatedResourceState>[1] = 'normal',
  resourceData?: Record<string, { kind: 'normal'; data: unknown }>,
) {
  const client = new QueryClient()
  return renderToStaticMarkup(
    <QueryClientProvider client={client}>
      <ManifestRenderer
        manifest={page}
        mode={mode}
        selectedComponentId="orders_table"
        resourceState={resourceData ?? createSimulatedResourceState(page, resourceKind)}
      />
    </QueryClientProvider>,
  )
}

describe('ManifestRenderer', () => {
  it('resolves PageComponent types through the registered Undakit component registry', () => {
    const markup = renderManifest(manifest())

    expect(markup).toContain('data-manifest-render-mode="preview"')
    expect(markup).toContain('Sales Order')
    expect(markup).toContain('&quot;total&quot;:0')
    expect(markup).toContain('aria-label="Orders"')
  })

  it('offers an emailed export of the filtered result set for a standard DocType list at runtime', () => {
    const markup = renderManifest(manifest(), 'runtime', 'normal', { orders: { kind: 'normal', data: { data: [{ name: 'SO-001' }] } } })
    expect(markup).toContain('Email filtered export')
    expect(markup.indexOf('aria-label="Orders"')).toBeLessThan(markup.indexOf('Email filtered export'))
  })

  it('hides the filtered export action when the list has no rows', () => {
    expect(renderManifest(manifest(), 'runtime', 'empty')).not.toContain('Email filtered export')
  })

  it('renders unsupported components through a typed fallback', () => {
    const page = manifest({
      spec: {
        ...manifest().spec,
        layout: {
          ...manifest().spec.layout,
          children: [
            {
              id: 'unknown',
              component: 'not_registered',
              version: 1,
              region: 'main',
              position: 0,
              props: { title: 'Unknown' },
            },
          ],
        },
      },
    })

    expect(renderManifest(page)).toContain('Unsupported component type: not_registered')
  })

  it('wraps real components with selection chrome only in editor mode', () => {
    const markup = renderManifest(manifest(), 'editor')

    expect(markup).toContain('data-component-id="orders_table"')
    expect(markup).toContain('aria-pressed="true"')
    expect(markup).toContain('Duplicate')
    expect(markup).toContain('Remove')
    expect(markup).toContain('Sales Order')
  })

  it('renders preview mode without editor chrome', () => {
    const markup = renderManifest(manifest(), 'preview')

    expect(markup).toContain('data-component-id="orders_table"')
    expect(markup).not.toContain('aria-pressed')
    expect(markup).not.toContain('Duplicate')
    expect(markup).not.toContain('Remove')
  })

  it('renders permission-denied state as a closed gate', () => {
    const markup = renderManifest(manifest(), 'preview', 'permission_denied')

    expect(markup).toContain('You do not have access to this yet')
    expect(markup).toContain('You do not have access to this data yet.')
  })

  it('renders offline and conflict states with explicit copy', () => {
    expect(renderManifest(manifest(), 'preview', 'offline')).toContain('This data is unavailable while offline.')
    expect(renderManifest(manifest(), 'preview', 'conflict')).toContain('This data has a conflict that needs review.')
  })

  it('renders stale state as a refreshable read path', () => {
    const markup = renderManifest(manifest(), 'preview', 'stale')

    expect(markup).toContain('Refreshing')
    expect(markup).toContain('Showing stale data while the resource refreshes.')
  })

  it('renders a register layout from the layout type, with status and action slots', () => {
    const base = manifest()
    const child = (id: string, region: string, position: number) => ({ id, component: id, version: 1, region, position, props: { label: id } })
    const page = manifest({
      spec: {
        ...base.spec,
        layout: {
          type: 'register',
          children: [child('catalogue', 'main', 0), child('lines', 'side', 0), child('chip', 'status', 0), child('hold', 'actions', 0)],
        },
      },
    })
    const markup = renderManifest(page, 'runtime')

    expect(markup).toContain('@min-[861px]/app:grid-cols-[minmax(0,1fr)_400px]')
    expect(markup).toMatch(/data-register-region="status"[^>]*>.*aria-label="chip"/)
    expect(markup).toMatch(/data-register-region="actions"[^>]*>.*aria-label="hold"/)
    expect(markup.indexOf('aria-label="catalogue"')).toBeLessThan(markup.indexOf('aria-label="lines"'))
  })

  it('does not infer a register from component names', () => {
    const base = manifest()
    const page = manifest({
      spec: {
        ...base.spec,
        layout: {
          type: 'two_panel',
          children: ['product_grid', 'cart_panel', 'payment_panel'].map((id, position) => ({ id, component: id, version: 1, region: 'main', position, props: {} })),
        },
      },
    })

    expect(renderManifest(page, 'runtime')).not.toContain('data-register-region')
  })

  it('valid source edits rerender through the same manifest runtime path', () => {
    const source = JSON.stringify({
      ...manifest(),
      spec: {
        ...manifest().spec,
        layout: {
          ...manifest().spec.layout,
          children: [
            {
              ...manifest().spec.layout.children[0],
              props: { title: 'Edited orders', desktop_columns: ['name'] },
            },
          ],
        },
      },
    })
    const parsed = JSON.parse(source) as PageManifest

    const markup = renderManifest(parsed)

    expect(markup).toContain('aria-label="Edited orders"')
    expect(markup).toContain('Sales Order')
  })
})
