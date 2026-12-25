import { describe, expect, it, vi } from 'vitest'
import { createStorefrontRenderer } from './storefront-renderer.mjs'
import { storefrontProductPath } from '../src/storefront-domain.ts'

const host = 'airtime.mradiafrica.com'
const settings = {
  business_name: 'Airtime & Co',
  storefront_slug: 'airtime',
  hero_title: 'Send credit <today>',
  hero_description: 'Top up safely & quickly.',
  catalogue_title: 'Choose credit',
  logo_url: '/api/v1/public/files/logo.png',
}
const products = [
  {
    name: 'record-1', product_id: 'safaricom-credit', product_name: 'Safaricom Credit',
    description: 'Airtime in KSh.', available: 1, pack_sizes_json: [
      { id: 'bamba-100', label: 'Bamba 100', price: 95, available: true },
    ],
  },
]
const flows = [{ name: 'flow-1', flow_id: 'order', flow_version: 1, flow_type: 'product_order', title: 'Order', description: 'Order product', fields_json: [{ id: 'contact_phone', label: 'Phone', type: 'phone', required: true }] }]

function fixtureFetch() {
  const calls = []
  const fetchImpl = vi.fn(async (input) => {
    const url = new URL(String(input))
    calls.push(url)
    if (url.hostname === 'cloud.internal') {
      return Response.json({ tenant_id: 'site-123', slug: 'airtime' })
    }
    if (url.pathname.endsWith('/Storefront%20Settings') || url.pathname.endsWith('/Storefront Settings')) {
      return Response.json({ data: [settings] })
    }
    if (url.pathname.endsWith('/Storefront%20Product') || url.pathname.endsWith('/Storefront Product')) {
      return Response.json({ data: products })
    }
    if (url.pathname.endsWith('/Customer%20Flow') || url.pathname.endsWith('/Customer Flow')) {
      return Response.json({ data: flows })
    }
    return new Response('not found', { status: 404 })
  })
  return { fetchImpl, calls }
}

function request(path = '/', requestHost = host) {
  return new Request('http://renderer.internal/render', {
    headers: { host: requestHost, 'x-forwarded-host': requestHost, 'x-forwarded-proto': 'https', 'x-hoja-original-uri': path },
  })
}

describe('published storefront renderer', () => {
  it('renders store identity, product names, prices, canonical and social tags in initial HTML', async () => {
    const { fetchImpl } = fixtureFetch()
    const render = createStorefrontRenderer({ cloudBaseURL: 'http://cloud.internal', engineBaseURL: 'http://engine.internal', fetchImpl, assetTags: '<script type="module" src="/assets/app.js"></script>' })
    const result = await render(request())
    const html = await result.text()
    expect(result.status).toBe(200)
    expect(result.headers.get('content-type')).toContain('text/html')
    expect(html).toContain('<title>Airtime &amp; Co</title>')
    expect(html).toContain('name="description" content="Top up safely &amp; quickly."')
    expect(html).toContain('rel="canonical" href="https://airtime.mradiafrica.com/"')
    expect(html).toContain('property="og:title" content="Airtime &amp; Co"')
    expect(html).toContain('property="og:image" content="https://airtime.mradiafrica.com/api/v1/public/files/logo.png"')
    expect(html).toContain('Safaricom Credit')
    expect(html).toContain('KSh 95')
    expect(html).toContain('/products/safaricom-credit--safaricom-credit')
    expect(html).toContain('id="hoja-ssr-storefront"')
    expect(html).toContain('"tenant_id":"site-123"')
    expect(html).toContain('"flows":[{"name":"flow-1"')
    expect(html).not.toContain('<today>')
  })

  it('escapes SSR bootstrap JSON so merchant content cannot close the data script', async () => {
    const { fetchImpl } = fixtureFetch()
    const hostileSettings = { ...settings, hero_title: '</script><script>alert(1)</script> & safe' }
    const safeFetch = vi.fn(async (input, options) => {
      const result = await fetchImpl(input, options)
      const url = new URL(String(input))
      if (url.pathname.endsWith('/Storefront%20Settings') || url.pathname.endsWith('/Storefront Settings')) return Response.json({ data: [hostileSettings] })
      return result
    })
    const render = createStorefrontRenderer({ cloudBaseURL: 'http://cloud.internal', engineBaseURL: 'http://engine.internal', fetchImpl: safeFetch })
    const html = await (await render(request())).text()
    const script = html.match(/<script type="application\/json" id="hoja-ssr-storefront">([^<]*)<\/script>/)
    expect(script).not.toBeNull()
    expect(script?.[1]).toContain('\\u003c/script\\u003e')
    expect(script?.[1]).toContain('\\u0026 safe')
  })

  it('renders detail pages at the same stable path with options, price, availability and product OG identity', async () => {
    const { fetchImpl } = fixtureFetch()
    const render = createStorefrontRenderer({ cloudBaseURL: 'http://cloud.internal', engineBaseURL: 'http://engine.internal', fetchImpl })
    const path = storefrontProductPath('safaricom-credit', '', 'Safaricom Credit')
    const result = await render(request(path))
    const html = await result.text()
    expect(result.status).toBe(200)
    expect(html).toContain('<title>Safaricom Credit | Airtime &amp; Co</title>')
    expect(html).toContain('property="og:type" content="product"')
    expect(html).toContain('Bamba 100')
    expect(html).toContain('KSh 95')
    expect(html).toContain('Available')
    expect(html).toContain('https://airtime.mradiafrica.com/products/safaricom-credit--safaricom-credit')
    expect(html).toContain('property="og:image" content="https://airtime.mradiafrica.com/_hoja-preview.svg?product=safaricom-credit"')
    const preview = await render(request('/_hoja-preview.svg?product=safaricom-credit'))
    const svg = await preview.text()
    expect(preview.status).toBe(200)
    expect(preview.headers.get('content-type')).toContain('image/svg+xml')
    expect(svg).toContain('<title id="title">Safaricom Credit | Airtime &amp; Co</title>')
    expect(svg).toContain('Airtime in KSh.')
  })

  it('keeps a known price in the initial catalog HTML when every option is unavailable', async () => {
    const unavailable = [{ ...products[0], available: 0, pack_sizes_json: [{ id: 'bamba-100', label: 'Bamba 100', price: 95, available: false }] }]
    const { fetchImpl } = fixtureFetch()
    const fetchWithUnavailable = vi.fn(async (input, options) => {
      const result = await fetchImpl(input, options)
      const url = new URL(String(input))
      if (url.pathname.endsWith('/Storefront%20Product') || url.pathname.endsWith('/Storefront Product')) return Response.json({ data: unavailable })
      return result
    })
    const render = createStorefrontRenderer({ cloudBaseURL: 'http://cloud.internal', engineBaseURL: 'http://engine.internal', fetchImpl: fetchWithUnavailable })
    const html = await (await render(request('/'))).text()
    expect(html).toContain('Safaricom Credit')
    expect(html).toContain('KSh 95')
    expect(html).toContain('Currently unavailable')
  })

  it('returns a real text robots file and XML sitemap with absolute product URLs', async () => {
    const { fetchImpl } = fixtureFetch()
    const render = createStorefrontRenderer({ cloudBaseURL: 'http://cloud.internal', engineBaseURL: 'http://engine.internal', fetchImpl })
    const robots = await render(request('/robots.txt'))
    expect(robots.status).toBe(200)
    expect(robots.headers.get('content-type')).toContain('text/plain')
    expect(await robots.text()).toContain('Sitemap: https://airtime.mradiafrica.com/sitemap.xml')
    const sitemap = await render(request('/sitemap.xml'))
    const xml = await sitemap.text()
    expect(sitemap.status).toBe(200)
    expect(sitemap.headers.get('content-type')).toContain('application/xml')
    expect(xml).toContain('<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">')
    expect(xml).toContain('<loc>https://airtime.mradiafrica.com/</loc>')
    expect(xml).toContain('<loc>https://airtime.mradiafrica.com/products/safaricom-credit--safaricom-credit</loc>')
  })

  it('returns store-branded 404 pages for unknown products and paths', async () => {
    const { fetchImpl } = fixtureFetch()
    const render = createStorefrontRenderer({ cloudBaseURL: 'http://cloud.internal', engineBaseURL: 'http://engine.internal', fetchImpl })
    for (const path of ['/products/missing--no-such-product', '/missing/path', '/products/not-a-real-product']) {
      const result = await render(request(path))
      const html = await result.text()
      expect(result.status).toBe(404)
      expect(result.headers.get('content-type')).toContain('text/html')
      expect(html).toContain('Airtime &amp; Co')
      expect(html).toContain('Browse the store')
    }
  })

  it('keeps cache bounded and serves the cached published records within the TTL', async () => {
    const { fetchImpl, calls } = fixtureFetch()
    const render = createStorefrontRenderer({ cloudBaseURL: 'http://cloud.internal', engineBaseURL: 'http://engine.internal', fetchImpl, ttlMs: 30_000, maxCacheEntries: 1 })
    await render(request('/'))
    const firstCount = calls.length
    await render(request('/sitemap.xml'))
    expect(calls).toHaveLength(firstCount)
  })

  it('does not treat reserved application hosts as published storefronts', async () => {
    const { fetchImpl } = fixtureFetch()
    const render = createStorefrontRenderer({ cloudBaseURL: 'http://cloud.internal', engineBaseURL: 'http://engine.internal', fetchImpl })
    const result = await render(request('/', 'app.mradiafrica.com'))
    expect(result.status).toBe(404)
    expect(fetchImpl).not.toHaveBeenCalled()
  })

  it('resolves custom domains through Cloud and uses the requested hostname in canonical URLs', async () => {
    const { fetchImpl } = fixtureFetch()
    const render = createStorefrontRenderer({ cloudBaseURL: 'http://cloud.internal', engineBaseURL: 'http://engine.internal', fetchImpl })
    const result = await render(request('/', 'shop.example.com'))
    const html = await result.text()
    expect(result.status).toBe(200)
    expect(html).toContain('rel="canonical" href="https://shop.example.com/"')
  })
})
