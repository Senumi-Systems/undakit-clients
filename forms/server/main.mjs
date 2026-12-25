import { createStorefrontRenderer } from './storefront-renderer.mjs'

const bundleIndex = await Bun.file(process.env.HOJA_INDEX_HTML || '/usr/share/nginx/html/index.html').text()
const assetTags = [
  bundleIndex.match(/<link[^>]+rel="stylesheet"[^>]*>/)?.[0] || '',
  bundleIndex.match(/<script[^>]+type="module"[^>]*><\/script>/)?.[0] || '',
].filter(Boolean).join('\n    ')

const render = createStorefrontRenderer({
  cloudBaseURL: process.env.UNDAKIT_CLOUD_URL || '',
  engineBaseURL: process.env.UNDAKIT_ENGINE_URL || '',
  assetTags,
  ttlMs: Number(process.env.HOJA_STOREFRONT_CACHE_TTL_MS) || 20_000,
})

Bun.serve({
  hostname: '127.0.0.1',
  port: Number(process.env.HOJA_RENDERER_PORT) || 3001,
  idleTimeout: 10,
  fetch: render,
})
