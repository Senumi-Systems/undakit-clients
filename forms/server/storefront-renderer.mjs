import {
  storefrontProductPath,
  storefrontProductSlug,
  storefrontSlugFromHostname,
} from '../src/storefront-domain.ts'

const settingsType = 'Storefront Settings'
const productType = 'Storefront Product'
const reservedHosts = new Set([
  'mradiafrica.com', 'hoja.app', 'www.mradiafrica.com', 'app.mradiafrica.com',
  'api.mradiafrica.com', 'auth.mradiafrica.com', 'admin.mradiafrica.com',
  'dashboard.mradiafrica.com', 'help.mradiafrica.com', 'status.mradiafrica.com',
  'cdn.mradiafrica.com', 'kora.mradiafrica.com', 'cloud.mradiafrica.com',
  'engine.mradiafrica.com', 'localhost', '127.0.0.1',
])

function isPublicHostCandidate(host) {
  return !reservedHosts.has(host) && host.length <= 253 && host.includes('.') &&
    host.split('.').every((label) => label.length > 0 && label.length <= 63 && /^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?$/i.test(label))
}

function escapeHTML(value) {
  return String(value ?? '').replace(/[&<>"']/g, (character) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  })[character])
}

function absoluteURL(host, path, protocol) {
  return `${protocol}://${host}${path}`
}

function absoluteImage(host, image, protocol) {
  if (!image) return ''
  return image.startsWith('/') ? absoluteURL(host, image, protocol) : image
}

function response(status, type, body, headers = {}) {
  return new Response(body, { status, headers: { 'Content-Type': type, 'X-Content-Type-Options': 'nosniff', ...headers } })
}

function escapeJSONForHTML(value) {
  return JSON.stringify(value).replace(/[<>&\u2028\u2029]/g, (character) => ({
    '<': '\\u003c', '>': '\\u003e', '&': '\\u0026', '\u2028': '\\u2028', '\u2029': '\\u2029',
  })[character])
}

function htmlPage({ title, description, canonical, image, type = 'website', content, assetTags = '', bootstrap = null }) {
  const social = [
    `<meta property="og:type" content="${escapeHTML(type)}">`,
    `<meta property="og:title" content="${escapeHTML(title)}">`,
    `<meta property="og:description" content="${escapeHTML(description)}">`,
    `<meta property="og:url" content="${escapeHTML(canonical)}">`,
    image ? `<meta property="og:image" content="${escapeHTML(image)}">` : '',
    `<meta name="twitter:card" content="${image ? 'summary_large_image' : 'summary'}">`,
    `<meta name="twitter:title" content="${escapeHTML(title)}">`,
    `<meta name="twitter:description" content="${escapeHTML(description)}">`,
    image ? `<meta name="twitter:image" content="${escapeHTML(image)}">` : '',
  ].filter(Boolean).join('\n    ')
  const bootstrapScript = bootstrap ? `<script type="application/json" id="hoja-ssr-storefront">${escapeJSONForHTML(bootstrap)}</script>` : ''
  return `<!doctype html>
<html lang="en"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="description" content="${escapeHTML(description)}"><link rel="canonical" href="${escapeHTML(canonical)}"><title>${escapeHTML(title)}</title>
    ${social}
    <script src="/hoja-runtime-config.js"></script>
    ${assetTags}
  </head><body><div id="root">${content}</div>${bootstrapScript}</body></html>`
}

function publishedData(payload) {
  if (Array.isArray(payload?.data)) return payload.data
  if (Array.isArray(payload?.data?.data)) return payload.data.data
  return []
}

function safeImageURL(value) {
  const image = String(value ?? '').trim()
  if (!image) return ''
  if (image.startsWith('/') && !image.startsWith('//')) return image
  try {
    const parsed = new URL(image)
    return parsed.protocol === 'https:' ? parsed.toString() : ''
  } catch { return '' }
}

function productOptions(product) {
  if (Array.isArray(product.pack_sizes_json)) return product.pack_sizes_json
  if (typeof product.pack_sizes_json === 'string') {
    try {
      const parsed = JSON.parse(product.pack_sizes_json)
      return Array.isArray(parsed) ? parsed : []
    } catch { return [] }
  }
  return []
}

function svgEscape(value) {
  return String(value ?? '').replace(/[&<>"']/g, (character) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;',
  })[character])
}

function previewImagePath(store, product) {
  if (product) return `/_hoja-preview.svg?product=${encodeURIComponent(product.product_id || product.name || '')}`
  return `/_hoja-preview.svg?store=${encodeURIComponent(store.slug)}`
}

function previewSVG(store, product) {
  const settings = store.settings
  const name = product?.product_name || product?.name || settings.business_name || store.slug || 'Store'
  const subtitle = product ? (product.description || 'Product from this store') : 'Storefront'
  const color = /^#[0-9a-f]{6}$/i.test(String(settings.brand_color || '')) ? settings.brand_color : '#3b4652'
  const initials = String(name).split(/\s+/).filter(Boolean).slice(0, 2).map((part) => part[0]).join('').toUpperCase() || 'S'
  return `<?xml version="1.0" encoding="UTF-8"?><svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630" viewBox="0 0 1200 630" role="img" aria-labelledby="title desc"><title id="title">${svgEscape(name)} | ${svgEscape(settings.business_name || store.slug)}</title><desc id="desc">${svgEscape(subtitle)}</desc><rect width="1200" height="630" fill="#f4f3ee"/><rect x="54" y="54" width="1092" height="522" rx="36" fill="#fff" stroke="#d9dce0" stroke-width="2"/><rect x="102" y="102" width="154" height="154" rx="28" fill="${svgEscape(color)}"/><text x="179" y="204" text-anchor="middle" font-family="Arial,sans-serif" font-size="70" font-weight="700" fill="#fff">${svgEscape(initials)}</text><text x="102" y="350" font-family="Arial,sans-serif" font-size="27" letter-spacing="4" fill="#59616a">${svgEscape(settings.business_name || store.slug)}</text><text x="102" y="432" font-family="Arial,sans-serif" font-size="52" font-weight="700" fill="#16191d">${svgEscape(name).slice(0, 72)}</text><text x="102" y="486" font-family="Arial,sans-serif" font-size="27" fill="#59616a">${svgEscape(subtitle).slice(0, 96)}</text></svg>`
}

function productPath(product, settings) {
  return storefrontProductPath(
    product.product_id ?? product.name ?? '',
    product.slug ?? product.product_slug ?? '',
    product.product_name ?? product.name ?? '',
  )
}

function formatPrice(value, currency) {
  const amount = Number(value)
  if (!Number.isFinite(amount)) return ''
  const rounded = Number.isInteger(amount) ? String(amount) : amount.toFixed(2).replace(/0+$/, '').replace(/\.$/, '')
  return `${currency === 'KES' ? 'KSh' : (currency || 'KSh')} ${rounded}`
}

function productContent(product, settings, host, protocol, isDetail) {
  const name = product.product_name || product.name || 'Product'
  const description = product.description || ''
  const path = productPath(product, settings)
  const options = productOptions(product)
  const available = product.available === true || Number(product.available) === 1
  const image = safeImageURL(product.image_url || product.image)
  const imageMarkup = image ? `<img src="${escapeHTML(image)}" alt="${escapeHTML(name)}">` : ''
  const optionsMarkup = options.length
    ? `<ul class="options">${options.map((option) => {
      const optionAvailable = available && (option.available === true || Number(option.available) === 1)
      return `<li><strong>${escapeHTML(option.label || option.name || 'Option')}</strong><span>Amount charged: ${escapeHTML(formatPrice(option.price, option.currency || 'KES'))}</span><span>${optionAvailable ? 'Available' : 'Unavailable'}</span></li>`
    }).join('')}</ul>`
    : ''
  const firstAvailable = options.find((option) => available && (option.available === true || Number(option.available) === 1))
  const firstPriced = firstAvailable || options[0]
  const firstPrice = firstPriced ? formatPrice(firstPriced.price, firstPriced.currency || 'KES') : ''
  return `<article class="product"${isDetail ? ' aria-labelledby="product-title"' : ''}>${imageMarkup}<div><h${isDetail ? '1 id="product-title"' : '2'}>${escapeHTML(name)}</h${isDetail ? '1' : '2'}>${description ? `<p>${escapeHTML(description)}</p>` : ''}${firstPrice ? `<p class="price">${escapeHTML(firstPrice)}</p>` : ''}<p class="availability">${available ? 'Available' : 'Currently unavailable'}</p>${optionsMarkup}${!isDetail ? `<a href="${escapeHTML(path)}">View product</a>` : ''}</div></article>`
}

function renderStore(store, host, protocol, path, assetTags) {
  const { settings, products } = store
  const businessName = settings.business_name || store.slug || 'Store'
  const productMatch = path.match(/^\/products\/([^/]+)\/?$/)
  const product = productMatch
    ? products.find((item) => {
      let slug = ''
      try { slug = decodeURIComponent(productMatch[1]) } catch { return false }
      return slug === storefrontProductSlug(item.product_id ?? item.name ?? '', item.slug ?? item.product_slug ?? '', item.product_name ?? item.name ?? '')
    })
    : null
  if (productMatch && !product) {
    const canonical = absoluteURL(host, path, protocol)
    const body = `<main class="not-found"><a href="/" aria-label="${escapeHTML(businessName)} home">${escapeHTML(businessName)}</a><h1>We can’t find that product</h1><p>This page may have moved or the product is no longer available.</p><a class="button" href="/">Browse the store</a></main>`
    return response(404, 'text/html; charset=utf-8', htmlPage({ title: `Page not found | ${businessName}`, description: `This product page was not found in ${businessName}.`, canonical, image: safeImageURL(settings.logo_url || settings.logo), content: body, assetTags, bootstrap: { ...store.bootstrap, not_found: true } }), { 'Cache-Control': 'public, max-age=10' })
  }
  if (productMatch || path === '/') {
    const selected = product ? [product] : products
    const title = product ? `${product.product_name || product.name} | ${businessName}` : businessName
    const description = product
      ? (product.description || `${product.product_name || product.name} from ${businessName}.`)
      : (settings.hero_description || `Browse products and place an order with ${businessName}.`)
    const canonicalPath = product ? productPath(product, settings) : '/'
    const image = product ? safeImageURL(product.image_url || product.image) : safeImageURL(settings.logo_url || settings.logo)
    const previewImage = absoluteImage(host, image || previewImagePath({ slug: store.slug, settings }, product), protocol)
    const content = `<main class="storefront"><header><a href="/" class="brand">${escapeHTML(businessName)}</a></header>${product ? `<nav aria-label="Breadcrumb"><a href="/">${escapeHTML(businessName)}</a> / ${escapeHTML(product.product_name || product.name)}</nav><section class="product-detail">${productContent(product, settings, host, protocol, true)}</section>` : `<section class="hero"><h1>${escapeHTML(settings.hero_title || businessName)}</h1>${settings.hero_description ? `<p>${escapeHTML(settings.hero_description)}</p>` : ''}<a class="button" href="#products">${escapeHTML(settings.hero_action || 'Browse products')}</a></section><section id="products" aria-label="Products"><h2>${escapeHTML(settings.catalogue_title || 'Products')}</h2>${products.length ? `<div class="products">${selected.map((item) => productContent(item, settings, host, protocol, false)).join('')}</div>` : `<p>No products are available right now.</p>`}</section>`}</main>`
    return response(200, 'text/html; charset=utf-8', htmlPage({ title, description, canonical: absoluteURL(host, canonicalPath, protocol), image: previewImage, type: product ? 'product' : 'website', content, assetTags, bootstrap: store.bootstrap }), { 'Cache-Control': 'public, max-age=20' })
  }
  const canonical = absoluteURL(host, path, protocol)
  const body = `<main class="not-found"><a href="/" aria-label="${escapeHTML(businessName)} home">${escapeHTML(businessName)}</a><h1>We can’t find this page</h1><p>This page may have moved or no longer exists.</p><a class="button" href="/">Browse the store</a></main>`
  return response(404, 'text/html; charset=utf-8', htmlPage({ title: `Page not found | ${businessName}`, description: `This page was not found in ${businessName}.`, canonical, image: safeImageURL(settings.logo_url || settings.logo), content: body, assetTags, bootstrap: { ...store.bootstrap, not_found: true } }), { 'Cache-Control': 'public, max-age=10' })
}

function renderSitemap(store, host, protocol) {
  const urls = [
    `<url><loc>${escapeHTML(absoluteURL(host, '/', protocol))}</loc></url>`,
    ...store.products.map((product) => `<url><loc>${escapeHTML(absoluteURL(host, productPath(product, store.settings), protocol))}</loc></url>`),
  ]
  return `<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${urls.join('')}</urlset>`
}

export function createStorefrontRenderer({ cloudBaseURL, engineBaseURL, fetchImpl = fetch, assetTags = '', ttlMs = 20_000, maxCacheEntries = 256 } = {}) {
  const cache = new Map()
  const fetchJSON = async (url, extraHeaders = {}) => {
    const result = await fetchImpl(url, { headers: { Accept: 'application/json', ...extraHeaders }, signal: AbortSignal.timeout(6000) })
    if (!result.ok) return { status: result.status, payload: null }
    return { status: result.status, payload: await result.json() }
  }
  const loadStore = async (host) => {
    const cached = cache.get(host)
    if (cached && cached.expiresAt > Date.now()) return { kind: 'ok', store: cached.store }
    if (cached) cache.delete(host)
    const hostSlug = storefrontSlugFromHostname(host)
    if (!isPublicHostCandidate(host)) return { kind: 'miss' }
    if (!cloudBaseURL || !engineBaseURL) return { kind: 'unavailable' }
    try {
      const resolveURL = new URL('/api/cloud/public/storefronts/resolve', cloudBaseURL)
      resolveURL.searchParams.set('hostname', host)
      const resolution = await fetchJSON(resolveURL)
      if (resolution.status === 404) return { kind: 'miss' }
      if (resolution.status < 200 || resolution.status >= 300) return { kind: 'unavailable' }
      const resolved = resolution.payload?.data || resolution.payload
      if (!resolved?.tenant_id || !resolved?.slug || (hostSlug && resolved.slug !== hostSlug)) return { kind: 'miss' }
      const tenantPrefix = `/s/${encodeURIComponent(resolved.tenant_id)}/api/v1/public/resource/`
      const settingsURL = new URL(`${tenantPrefix}${encodeURIComponent(settingsType)}?limit=1`, engineBaseURL)
      const productsURL = new URL(`${tenantPrefix}${encodeURIComponent(productType)}?limit=100`, engineBaseURL)
      const flowsURL = new URL(`${tenantPrefix}${encodeURIComponent('Customer Flow')}?limit=100`, engineBaseURL)
      const forwardedHeaders = { 'X-Forwarded-Host': host, 'X-Forwarded-Proto': 'https' }
      const [settingsResult, productsResult, flowsResult] = await Promise.all([fetchJSON(settingsURL, forwardedHeaders), fetchJSON(productsURL, forwardedHeaders), fetchJSON(flowsURL, forwardedHeaders)])
      if ([settingsResult.status, productsResult.status, flowsResult.status].some((status) => status === 404 || status < 200 || status >= 300)) return { kind: 'unavailable' }
      const settings = publishedData(settingsResult.payload)[0]
      const products = publishedData(productsResult.payload)
      const flows = publishedData(flowsResult.payload)
      if (!settings || settings.status && settings.status !== 'published') return { kind: 'not-found' }
      const store = { slug: resolved.slug, settings, products, flows, bootstrap: { tenant_id: resolved.tenant_id, slug: resolved.slug, settings, products, flows } }
      cache.set(host, { store, expiresAt: Date.now() + ttlMs })
      while (cache.size > maxCacheEntries) cache.delete(cache.keys().next().value)
      return { kind: 'ok', store }
    } catch (error) {
      return { kind: 'unavailable', error }
    }
  }

  return async function render(request) {
    const host = String(request.headers.get('x-forwarded-host') || request.headers.get('host') || '').split(',')[0].trim().toLowerCase().replace(/:\d+$/, '')
    const originalURI = request.headers.get('x-hoja-original-uri') || new URL(request.url).pathname
    const requested = new URL(originalURI, `https://${host || 'invalid.local'}`)
    const path = requested.pathname
    const protocol = request.headers.get('x-forwarded-proto') === 'http' ? 'http' : 'https'
    if (path === '/_healthz') return response(200, 'text/plain; charset=utf-8', 'ok\n', { 'Cache-Control': 'no-store' })
    if (!host || !isPublicHostCandidate(host)) return response(404, 'text/plain; charset=utf-8', 'Not found\n', { 'Cache-Control': 'no-store' })
    const loaded = await loadStore(host)
    if (loaded.kind !== 'ok') {
      if (loaded.kind === 'miss') return response(418, 'text/plain; charset=utf-8', 'Not a published storefront\n', { 'Cache-Control': 'no-store' })
      const status = loaded.kind === 'not-found' ? 404 : 503
      const label = storefrontSlugFromHostname(host) || host
      const title = loaded.kind === 'not-found' ? 'Store not found' : 'Store temporarily unavailable'
      const description = loaded.kind === 'not-found' ? 'This storefront is not published.' : 'Please try again in a moment.'
      const body = `<main class="not-found"><h1>${title}</h1><p>${escapeHTML(description)}</p><p>${escapeHTML(label)}</p></main>`
      return response(status, 'text/html; charset=utf-8', htmlPage({ title: `${title} | ${label}`, description, canonical: absoluteURL(host, path, protocol), content: body, assetTags }), { 'Cache-Control': 'no-store' })
    }
    const { store } = loaded
    if (path === '/_hoja-preview.svg') {
      const productID = requested.searchParams.get('product')
      const product = productID ? store.products.find((item) => String(item.product_id || item.name || '') === productID) : null
      if (productID && !product) return response(404, 'image/svg+xml; charset=utf-8', '<svg xmlns="http://www.w3.org/2000/svg"/>', { 'Cache-Control': 'no-store' })
      return response(200, 'image/svg+xml; charset=utf-8', previewSVG(store, product), { 'Cache-Control': 'public, max-age=20' })
    }
    if (path === '/robots.txt') {
      return response(200, 'text/plain; charset=utf-8', `User-agent: *\nAllow: /\nSitemap: ${absoluteURL(host, '/sitemap.xml', protocol)}\n`, { 'Cache-Control': 'public, max-age=20' })
    }
    if (path === '/sitemap.xml') {
      return response(200, 'application/xml; charset=utf-8', renderSitemap(store, host, protocol), { 'Cache-Control': 'public, max-age=20' })
    }
    return renderStore(store, host, protocol, path, assetTags)
  }
}
