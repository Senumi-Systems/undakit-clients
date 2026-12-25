// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { engine, sitePrefix, storefrontTenantPrefix } from './engine'

afterEach(() => { vi.unstubAllGlobals(); window.history.replaceState({}, '', '/'); document.cookie = 'undakit_site=; Max-Age=0; path=/' })

describe('forms Engine adapter', () => {
  it('treats Engine null views as an empty workspace', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(JSON.stringify({ data: null }), { status: 200 })))
    await expect(engine.listForms()).resolves.toEqual([])
  })

  it('saves a new form when Engine returns a null view list', async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(new Response(JSON.stringify({ data: null }), { status: 200 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ data: { version_id: 'draft-1' } }), { status: 200 }))
    vi.stubGlobal('fetch', fetchMock)
    await expect(engine.saveForm({ name: 'form_feedback', label: 'Feedback', route: '/forms/feedback', source_doctype: 'Form Response', questions: [] })).resolves.toEqual({ version_id: 'draft-1' })
    expect(fetchMock).toHaveBeenCalledTimes(2)
    expect(fetchMock.mock.calls[1][0]).toBe('/api/v1/system/views')
    expect(fetchMock.mock.calls[1][1].method).toBe('POST')
  })

  it('keeps tenant path prefixes on API requests and public share routes', async () => {
    window.history.replaceState({}, '', '/s/acme/forms')
    expect(sitePrefix()).toBe('/s/acme')
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify({ data: { ok: true } }), { status: 200 }))
    vi.stubGlobal('fetch', fetchMock)
    await engine.submit('/forms/feedback', { overall_rating: 5 }, 'opaque-session-uuid', '', { utm_source: 'newsletter' })
    expect(fetchMock.mock.calls[0][0]).toBe('/s/acme/api/v1/v?route=%2Fforms%2Ffeedback')
    expect(JSON.parse(fetchMock.mock.calls[0][1].body)).toEqual({ answers_json: { __public_form: { answers: { overall_rating: 5 }, url_context: { utm_source: 'newsletter' } } }, company_website: '' })
    expect(fetchMock.mock.calls[0][1].headers.get('Idempotency-Key')).toBe('opaque-session-uuid')
  })

  it('starts and checks public checkout without forwarding tenant cookies', async () => {
    window.history.replaceState({}, '', '/s/acme/shop/airtime')
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(new Response(JSON.stringify({ data: { capability: 'c'.repeat(64), state: 'pending' } }), { status: 202 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ data: { state: 'confirmed' } }), { status: 200 }))
    vi.stubGlobal('fetch', fetchMock)
    const started = await engine.startPublicCheckout({ route: '/storefront-checkout', component_id: 'checkout', action_id: 'pay', source_id: 'attempt-1' })
    expect(started).toEqual({ capability: 'c'.repeat(64), state: 'pending' })
    expect(fetchMock.mock.calls[0][0]).toBe('/s/acme/api/v1/v/checkout')
    expect(fetchMock.mock.calls[0][1].credentials).toBe('omit')
    expect(JSON.parse(fetchMock.mock.calls[0][1].body)).toEqual({ route: '/storefront-checkout', component_id: 'checkout', action_id: 'pay', source_id: 'attempt-1' })
    await expect(engine.getPublicCheckoutStatus('c'.repeat(64))).resolves.toBe('confirmed')
    expect(fetchMock.mock.calls[1][0]).toBe('/s/acme/api/v1/v/checkout/status')
    expect(fetchMock.mock.calls[1][1].credentials).toBe('omit')
    expect(JSON.parse(fetchMock.mock.calls[1][1].body)).toEqual({ capability: 'c'.repeat(64) })
  })

  it('sets up the public checkout View and publishes the workflow only once', async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(new Response(JSON.stringify({ data: [] }), { status: 200 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ data: { version_id: 'view-v1' } }), { status: 201 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ data: { status: 'ok' } }), { status: 200 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ data: [] }), { status: 200 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ data: { status: 'succeeded' } }), { status: 200 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ data: { definition_id: 'storefront-checkout-payment', version: 1 } }), { status: 201 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ data: [] }), { status: 200 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ data: { version_id: 'view-v1' } }), { status: 200 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ data: { status: 'ok' } }), { status: 200 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ data: [{ definition_id: 'storefront-checkout-payment', version: 1 }] }), { status: 200 }))
    vi.stubGlobal('fetch', fetchMock)
    await engine.ensureStorefrontCheckoutView()
    await engine.ensureStorefrontCheckoutView()
    const workflowPosts = fetchMock.mock.calls.filter(([url, init]) => url === '/api/v2/workflow-definitions' && init?.method === 'POST')
    expect(workflowPosts).toHaveLength(1)
    expect(workflowPosts[0][1].headers.get('Idempotency-Key')).toBe('storefront-checkout-payment-v1')
    expect(JSON.parse(workflowPosts[0][1].body).steps[0].wait.outcome_routes).toMatchObject({ confirmed: 'paid', failed: 'failed', cancelled: 'cancelled', expired: 'expired' })
    const previewPost = fetchMock.mock.calls.find(([url, init]) => url === '/api/v2/workflow-definitions/preview' && init?.method === 'POST')
    expect(previewPost).toBeDefined()
    expect(JSON.parse(previewPost![1].body).record).toEqual({})
    const viewPost = fetchMock.mock.calls.find(([url, init]) => url === '/api/v1/system/views' && init?.method === 'POST')
    expect(viewPost).toBeDefined()
    expect(JSON.parse(viewPost![1].body).components[0].type).toBe('payment_panel')
    expect(JSON.parse(viewPost![1].body).components[0].actions[0].type).toBe('create_transaction')
  })

  it('keeps the active Engine tenant in local storefront links from the unscoped dev workspace', () => {
    document.cookie = 'undakit_site=site-1797917207217751056; path=/'
    expect(storefrontTenantPrefix()).toBe('/s/site-1797917207217751056')
  })

  it('updates an existing managed storefront validation script to the current definition', async () => {
    const definition = { name: 'storefront_sales_order_before_insert_v1', script_type: 'doc_event' as const, doctype: 'Sales Order', event: 'before_insert' as const, priority: 10, timeout_ms: 5000, script: 'return { doc: __undakit_event__.doc };' }
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(new Response(JSON.stringify({ data: [{ ...definition, script: 'old version', is_active: true }] }), { status: 200 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ data: { status: 'ok' } }), { status: 200 }))
    vi.stubGlobal('fetch', fetchMock)
    await expect(engine.ensureLifecycleScript(definition)).resolves.toBeUndefined()
    expect(fetchMock).toHaveBeenCalledTimes(2)
    expect(fetchMock.mock.calls[1][0]).toBe(`/api/v1/system/script/${definition.name}`)
    expect(fetchMock.mock.calls[1][1].method).toBe('PUT')
    expect(JSON.parse(fetchMock.mock.calls[1][1].body)).toEqual(definition)
  })

  it('reads the public view envelope returned by Engine', async () => {
    const view = { name: 'feedback', route: '/forms/feedback', label: 'Feedback', source_doctype: 'Form Feedback', type: 'form', layout: 'single', components: [], public_access: { enabled: true, allow_mutations: true, components: ['form'] } }
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(JSON.stringify({ data: { view, components: [], is_public: true } }), { status: 200 })))
    await expect(engine.publicView('/forms/feedback')).resolves.toEqual({ view, components: [], is_public: true })
  })

  it('loads shared response summaries by route and preserves total metadata', async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify({ data: [{ id: 'resp-1', form: 'feedback', route: '/forms/feedback', form_version: 'v2', created_at: '2026-12-21', answers: { overall_rating: 5 } }], meta: { total: 24 } }), { status: 200 }))
    vi.stubGlobal('fetch', fetchMock)
    await expect(engine.responses('/forms/feedback')).resolves.toMatchObject({ meta: { total: 24 }, data: [{ id: 'resp-1', answers: { overall_rating: 5 } }] })
    const requested = new URL(`http://forms.test${fetchMock.mock.calls[0][0]}`)
    expect(requested.pathname).toBe('/api/v1/system/forms/responses')
    expect(requested.searchParams.get('route')).toBe('/forms/feedback')
    expect(requested.searchParams.get('limit')).toBe('100')
    expect(requested.searchParams.get('offset')).toBe('0')
  })

  it('loads response details through the form-scoped response endpoint', async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify({ data: { id: 'resp 1', form: 'feedback', route: '/forms/feedback', form_version: 'v2', created_at: '2026-12-21', answers: { feedback: 'Good' } } }), { status: 200 }))
    vi.stubGlobal('fetch', fetchMock)
    await expect(engine.responseDetail('/forms/feedback', 'resp 1')).resolves.toMatchObject({ id: 'resp 1', answers: { feedback: 'Good' } })
    expect(fetchMock.mock.calls[0][0]).toBe('/api/v1/system/forms/responses/resp%201?route=%2Fforms%2Ffeedback')
  })

  it('downloads the server-shaped formula-safe CSV export', async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response('created_at,feedback\n2026-12-21,=safe', { status: 200, headers: { 'Content-Type': 'text/csv' } }))
    vi.stubGlobal('fetch', fetchMock)
    await expect(engine.exportResponses('/forms/feedback')).resolves.toBe('created_at,feedback\n2026-12-21,=safe')
    expect(fetchMock.mock.calls[0][0]).toBe('/api/v1/system/forms/responses/export?route=%2Fforms%2Ffeedback')
  })

  it('creates and verifies only the shared response DocType', async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(new Response(JSON.stringify({ error: { code: 'doctype.already_exists', message: 'DocType already exists' } }), { status: 409 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ data: { status: 'Active', doctype: { name: 'Form Response', module: 'Forms', fields: [{ fieldname: 'answers_json', fieldtype: 'JSON' }], public_access: { enabled: true, fields: ['answers_json'] } } } }), { status: 200 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ data: { status: 'Active' } }), { status: 200 }))
    vi.stubGlobal('fetch', fetchMock)
    await expect(engine.ensureResponseType()).resolves.toBeUndefined()
    expect(fetchMock).toHaveBeenCalledTimes(3)
    expect(fetchMock.mock.calls[0][0]).toBe('/api/v1/system/doctype?activate=true')
    expect(JSON.parse(fetchMock.mock.calls[0][1].body).name).toBe('Form Response')
    expect(fetchMock.mock.calls[1][0]).toBe('/api/v1/system/doctype/Form%20Response')
    expect(fetchMock.mock.calls[2][0]).toBe('/api/v1/system/doctype/Form%20Response?activate=true')
    const update = JSON.parse(fetchMock.mock.calls[2][1].body) as { public_access: { allow_create?: boolean; create_fields?: string[] } }
    expect(update.public_access).toMatchObject({ allow_create: true, create_fields: ['answers_json'] })
  })
})
