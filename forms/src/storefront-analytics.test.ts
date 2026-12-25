// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const queueKey = 'hoja.storefront.analytics.queue.v1'
const originalFetch = globalThis.fetch

beforeEach(() => {
  localStorage.clear()
  sessionStorage.clear()
  vi.stubGlobal('matchMedia', (query: string) => ({ matches: query.includes('767px'), media: query, addEventListener: vi.fn(), removeEventListener: vi.fn() }))
  window.__HOJA_ANALYTICS_CONFIG__ = { posthogProjectKey: 'public-project-token', posthogApiHost: 'https://us.i.posthog.com' }
  globalThis.fetch = vi.fn(async (_input: RequestInfo | URL, init?: RequestInit) => {
    const request = JSON.parse(String(init?.body)) as { batch: Array<{ uuid: string }> }
    return new Response(JSON.stringify({ results: Object.fromEntries(request.batch.map((event) => [event.uuid, { result: 'ok' }])) }), { status: 200 })
  }) as typeof fetch
})

afterEach(() => {
  globalThis.fetch = originalFetch
  delete window.__HOJA_ANALYTICS_CONFIG__
  vi.unstubAllGlobals()
})

describe('storefront analytics', () => {
  it('emits only safe, allowlisted journey metadata', async () => {
    const { flushStorefrontEvents, trackStorefrontEvent } = await import('./storefront-analytics')
    trackStorefrontEvent('search_submitted', { storeShape: 'small_variants' })
    await flushStorefrontEvents()

    expect(globalThis.fetch).toHaveBeenCalledTimes(1)
    const [url, init] = vi.mocked(globalThis.fetch).mock.calls[0]
    expect(String(url)).toBe('https://us.i.posthog.com/i/v1/analytics/events')
    expect(new Headers(init?.headers).get('Authorization')).toBe('Bearer public-project-token')
    expect(new Headers(init?.headers).get('PostHog-Sdk-Info')).toBe('hoja-storefront/1.0.0')
    const batch = JSON.parse(String(init?.body)) as { batch: Array<{ event: string; distinct_id: string; timestamp: string; properties: Record<string, unknown>; options: { process_person_profile: boolean } }> }
    const body = batch.batch[0]
    expect(body.event).toBe('search_submitted')
    expect(body.distinct_id).toMatch(/^[\w-]{16,80}$/)
    expect(body.timestamp).toMatch(/^\d{4}-\d\d-\d\dT/)
    expect(body.options.process_person_profile).toBe(false)
    expect(body.properties).toMatchObject({ flow_type: 'store', store_shape: 'small_variants', device_class: 'mobile' })
    expect(Object.keys(body.properties).sort()).toEqual(['device_class', 'flow_type', 'journey_id', 'store_id', 'store_shape'].sort())
  })

  it('keeps privacy-safe events queued when PostHog is not configured', async () => {
    window.__HOJA_ANALYTICS_CONFIG__ = { posthogProjectKey: '', posthogApiHost: 'https://us.i.posthog.com' }
    const { flushStorefrontEvents, trackStorefrontEvent } = await import('./storefront-analytics')
    trackStorefrontEvent('request_submitted', { flowType: 'request', storeShape: 'category_driven', fieldCount: 2, stepCount: 3 })
    await flushStorefrontEvents()

    expect(globalThis.fetch).not.toHaveBeenCalled()
    const queued = JSON.parse(localStorage.getItem(queueKey) || '[]') as Array<{ properties: Record<string, unknown> }>
    expect(queued).toHaveLength(1)
    expect(queued[0].properties).toMatchObject({ flow_type: 'request', store_shape: 'category_driven', field_count: 2, step_count: 3 })
    expect(JSON.stringify(queued[0])).not.toMatch(/phone|email|address|customer.?name|answers/i)
  })
})
