import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { api, UndakitApiError } from './client'
import type { ApplicationCatalog, ApplicationCatalogOperation, ApplicationCatalogQuery, BusinessScope, OperationReceipt } from '@/generated/engine-v2'

const tenant: BusinessScope = { tenant_id: 'tenant-a', kind: 'tenant' }
const entity: BusinessScope = { tenant_id: 'tenant-a', kind: 'legal_entity', legal_entity_id: 'entity-a' }

function catalog(scope: BusinessScope): ApplicationCatalog {
  return {
    revision: 7,
    business_scope: scope,
    modules: [],
    published_queries: [],
    published_projections: [],
    published_operations: [],
    schemas: [],
    allowed_entity_choices: [],
    available_scopes: [tenant, entity],
    blockers: [],
  }
}

function receipt(scope: BusinessScope): OperationReceipt {
  return {
    execution_id: 'exec-1',
    operation_ref: 'sales.orders~sales.orders~accept',
    business_scope: scope,
    status: 'completed',
    output_schema: { id: 'sales.accept.output', version: 1 },
    output: { accepted: true },
    revision: '9',
  }
}

const query: ApplicationCatalogQuery = {
  owner_module_id: 'sales.orders', name: 'list', capability: 'sales.read', route: '/api/v1/modules/sales.orders/queries/list',
  input_schema: { id: 'sales.list.input', version: 1 }, output_schema: { id: 'sales.list.output', version: 1 },
  scope_policy: 'entity_owned', allowed_fields: ['id', 'status'], page_limit: 50,
  presentation: { title: 'Sales' },
}

const operation: ApplicationCatalogOperation = {
  operation_ref: 'sales.orders~sales.orders~accept', owner_module_id: 'sales.orders',
  capability: 'sales.orders', operation: 'accept', input_schema: { id: 'sales.accept.input', version: 1 },
  output_schema: { id: 'sales.accept.output', version: 1 }, availability: 'available', permissions: [],
  presentation: { title: 'Accept' },
}

describe('immutable scoped Engine transport', () => {
  beforeEach(() => {
    vi.stubGlobal('window', {
      location: { pathname: '/s/acme/workspace', host: 'studio.example.test', origin: 'https://studio.example.test' },
      __UNDAKIT_UI_CONFIG__: { apiBaseUrl: 'https://engine.example.test' },
    })
    vi.stubGlobal('document', { cookie: 'undakit_csrf=csrf%20token', getElementById: () => null })
    vi.stubGlobal('fetch', vi.fn())
  })

  afterEach(() => vi.unstubAllGlobals())

  it('sends only the explicit legal entity and preserves cookie, CSRF, and abort signal', async () => {
    const controller = new AbortController()
    vi.mocked(fetch).mockResolvedValueOnce(new Response(JSON.stringify({ data: catalog(entity) }), { status: 200 }))

    const result = await api.forBusinessScope(entity).getApplicationCatalog(controller.signal)

    expect(result.business_scope).toEqual(entity)
    const [url, init] = vi.mocked(fetch).mock.calls[0]
    expect(url).toBe('https://studio.example.test/s/acme/api/v2/modules/catalog')
    expect(init?.credentials).toBe('same-origin')
    expect(init?.signal).toBe(controller.signal)
    expect(init?.headers).toMatchObject({ 'X-Undakit-Legal-Entity-ID': 'entity-a' })
    expect(init?.headers).not.toHaveProperty('X-Undakit-CSRF-Token')

    vi.mocked(fetch).mockResolvedValueOnce(new Response(JSON.stringify({ data: { ok: true } }), { status: 200 }))
    await api.forBusinessScope(entity).post('/api/v2/requests', {})
    const [, mutation] = vi.mocked(fetch).mock.calls[1]
    expect((mutation?.headers as Record<string, string>)['X-Undakit-CSRF-Token']).toBe('csrf token')
  })

  it('does not send an entity header for tenant scope and rejects a mismatched catalog', async () => {
    vi.mocked(fetch).mockResolvedValueOnce(new Response(JSON.stringify({ data: catalog(entity) }), { status: 200 }))

    await expect(api.forBusinessScope(tenant).getApplicationCatalog()).rejects.toThrow('catalog scope does not match')
    expect(vi.mocked(fetch).mock.calls[0][1]?.headers).not.toHaveProperty('X-Undakit-Legal-Entity-ID')
  })

  it('keeps concurrent entity calls request-local', async () => {
    vi.mocked(fetch)
      .mockResolvedValueOnce(new Response(JSON.stringify({ data: catalog(entity) }), { status: 200 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ data: catalog({ ...entity, legal_entity_id: 'entity-b' }) }), { status: 200 }))
    const entityB = { ...entity, legal_entity_id: 'entity-b' }

    const [first, second] = await Promise.all([
      api.forBusinessScope(entity).getApplicationCatalog(),
      api.forBusinessScope(entityB).getApplicationCatalog(),
    ])

    expect(first.business_scope).toEqual(entity)
    expect(second.business_scope).toEqual(entityB)
    expect(vi.mocked(fetch).mock.calls[0][1]?.headers).toMatchObject({ 'X-Undakit-Legal-Entity-ID': 'entity-a' })
    expect(vi.mocked(fetch).mock.calls[1][1]?.headers).toMatchObject({ 'X-Undakit-Legal-Entity-ID': 'entity-b' })
  })

  it('sends the stable operation key in both header and canonical command, then validates the receipt', async () => {
    vi.mocked(fetch).mockResolvedValueOnce(new Response(JSON.stringify({ data: receipt(entity) }), { status: 202 }))
    const scoped = api.forBusinessScope(entity)
    const key = 'intent-stable-1'

    const result = await scoped.executePublishedOperation(operation, { id: 'order-1' }, key)

    expect(result.status).toBe('completed')
    const [, init] = vi.mocked(fetch).mock.calls[0]
    expect((init?.headers as Record<string, string>)['Idempotency-Key']).toBe(key)
    expect(JSON.parse(String(init?.body))).toMatchObject({ meta: { idempotency_key: key }, input_schema: { id: 'sales.accept.input', version: 1 } })
  })

  it('rejects malformed success bodies instead of synthesizing completion', async () => {
    vi.mocked(fetch).mockResolvedValueOnce(new Response(JSON.stringify({ data: { status: 'completed' } }), { status: 200 }))

    await expect(api.forBusinessScope(entity).executePublishedOperation(operation, {}, 'intent-stable-2'))
      .rejects.toThrow('Invalid Undakit contract: OperationReceipt')
  })

  it('allows authorized receipt lookup when the published operation is draining', async () => {
    vi.mocked(fetch).mockResolvedValueOnce(new Response(JSON.stringify({ data: receipt(entity) }), { status: 200 }))

    const result = await api.forBusinessScope(entity).lookupPublishedOperation({ ...operation, availability: 'draining' }, 'intent-before-drain')

    expect(result.execution_id).toBe('exec-1')
    expect(String(vi.mocked(fetch).mock.calls[0][0])).toContain('/api/v2/module-executions/lookup')
    expect(JSON.parse(String(vi.mocked(fetch).mock.calls[0][1]?.body))).toEqual({ operation_ref: operation.operation_ref, idempotency_key: 'intent-before-drain' })
  })

  it('executes only the exact catalog query route and preserves query metadata', async () => {
    const resultBody = {
      data: [{ id: 'sale-1', status: 'issued' }], next_cursor: 'page-2', snapshot_token: 'snapshot-1',
      source_cursor: 'cursor-8', source_revision: 'revision-8', as_of: '2026-11-03T10:00:00Z', freshness: 'fresh',
    }
    vi.mocked(fetch).mockResolvedValueOnce(new Response(JSON.stringify({ data: resultBody }), { status: 200 }))

    const result = await api.forBusinessScope(entity).executePublishedQuery(query, { status: 'issued' }, '', 20)

    expect(result).toEqual(resultBody)
    const [url, init] = vi.mocked(fetch).mock.calls[0]
    expect(url).toBe('https://studio.example.test/s/acme/api/v1/modules/sales.orders/queries/list')
    expect(init?.headers).toMatchObject({ 'X-Undakit-Legal-Entity-ID': 'entity-a' })
    expect(JSON.parse(String(init?.body))).toEqual({ input: { status: 'issued' }, cursor: '', limit: 20 })
  })

  it('rejects malformed published query results and unavailable catalog operations', async () => {
    vi.mocked(fetch).mockResolvedValueOnce(new Response(JSON.stringify({ data: { data: [], freshness: 'fresh' } }), { status: 200 }))
    await expect(api.forBusinessScope(entity).executePublishedQuery(query, {}, '', 20))
      .rejects.toThrow('Invalid Undakit contract: QueryResult')

    expect(() => api.forBusinessScope(entity).executePublishedOperation({ ...operation, availability: 'draining' }, {}, 'stable'))
      .toThrow('not currently available')
    expect(fetch).toHaveBeenCalledTimes(1)
  })

  it('preserves HTTP status and typed Engine errors', async () => {
    vi.mocked(fetch).mockResolvedValueOnce(new Response(JSON.stringify({ error: { type: 'permission.denied', message: 'No access' } }), { status: 403 }))

    await expect(api.forBusinessScope(entity).getApplicationCatalog()).rejects.toMatchObject({ status: 403, code: 'permission.denied' })
  })
})

describe('refused record saves', () => {
  beforeEach(() => {
    vi.stubGlobal('window', {
      location: { pathname: '/s/acme/workspace', host: 'studio.example.test', origin: 'https://studio.example.test' },
      __UNDAKIT_UI_CONFIG__: { apiBaseUrl: 'https://engine.example.test' },
    })
    vi.stubGlobal('document', { cookie: 'undakit_csrf=csrf%20token', getElementById: () => null })
    vi.stubGlobal('fetch', vi.fn())
  })

  afterEach(() => vi.unstubAllGlobals())

  it('reads the Engine validation shape into friendly messages, fields and the first field', async () => {
    const body = {
      error: {
        code: 'kernel.VALIDATION_FAILED',
        message: 'validation failed',
        details: { fields: [
          { doctype: 'Kitchen Order', field: 'dining_table', type: 'LinkValidationError', message: 'The table you picked no longer exists. Choose another one.' },
          { doctype: 'Journal Entry', type: 'ValidationError', message: 'Debits and credits must be equal.' },
        ] },
      },
    }
    vi.mocked(fetch).mockResolvedValueOnce(new Response(JSON.stringify(body), { status: 400 }))
    const error = await api.get<unknown>('/api/v1/resource/Kitchen Order/KO-1').catch((cause: unknown) => cause)
    expect(error).toBeInstanceOf(UndakitApiError)
    const failure = error as UndakitApiError
    expect(failure.message).toBe('Please fix the highlighted fields and try again.')
    expect(failure.code).toBe('kernel.VALIDATION_FAILED')
    expect(failure.field).toBe('dining_table')
    expect(failure.fields.map((entry) => entry.message)).toEqual([
      'The table you picked no longer exists. Choose another one.',
      'Debits and credits must be equal.',
    ])
  })
})
