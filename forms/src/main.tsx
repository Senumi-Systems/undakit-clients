import React from 'react'
import { createRoot } from 'react-dom/client'
// Import global styles through Vite's module graph. A literal /src/style.css
// link is served as JavaScript in dev and can flash an unstyled first paint.
import './style.css'
// Storefronts are selected at runtime by hostname. Import their styles in the
// entry bundle so the page never paints before its route-specific CSS arrives.
import './storefront.css'
import { setResolvedStorefrontSlug, setResolvedStorefrontTenant } from './engine'
import { storefrontSlugFromHostname } from './storefront-domain'
import type { StorefrontSSRData } from './storefront'

function readSSRStorefront(): StorefrontSSRData | undefined {
  const node = document.getElementById('hoja-ssr-storefront')
  if (!node?.textContent) return undefined
  try {
    const value = JSON.parse(node.textContent) as StorefrontSSRData
    if (!value.tenant_id || !value.slug || !value.settings || !Array.isArray(value.products) || !Array.isArray(value.flows)) return undefined
    setResolvedStorefrontTenant(value.tenant_id)
    setResolvedStorefrontSlug(value.slug)
    return value
  } catch { return undefined }
}

const route = location.pathname.replace(/^\/s\/[^/]+(?=\/)/, '').replace(/\/$/, '') || '/'
const ssrStorefront = readSSRStorefront()
const isStorefrontHost = Boolean(storefrontSlugFromHostname(location.hostname) || ssrStorefront)
let verificationToken = ''
if (route === '/verify') {
  verificationToken = new URLSearchParams(location.hash.slice(1)).get('token') || ''
  history.replaceState(null, '', `${location.pathname}${location.search}`)
}
const root = createRoot(document.getElementById('root')!)
if (!ssrStorefront) root.render(<main aria-busy="true" style={{ minHeight: '100vh', padding: '24px', color: '#626b64', font: '13px system-ui, sans-serif' }}>Opening Hoja…</main>)

async function resolveStorefrontHost(): Promise<boolean> {
  try {
    const response = await fetch(`/api/cloud/public/storefronts/resolve?hostname=${encodeURIComponent(location.hostname)}`, { headers: { Accept: 'application/json' } })
    const result = await response.json().catch(() => ({})) as { tenant_id?: string; slug?: string }
    if (!response.ok || !result.tenant_id || !result.slug) return false
    setResolvedStorefrontTenant(result.tenant_id)
    setResolvedStorefrontSlug(result.slug)
    return true
  } catch { return false }
}

async function renderRoute() {
  // Preserve the server-rendered branded 404 instead of allowing the SPA
  // fallback to replace an unknown path on a published custom domain.
  if (ssrStorefront?.not_found) return
  // Public form links may use the tenant root plus ?route=/forms/....
  // They must enter the app's public-form renderer before the marketing
  // landing route handles `/`.
  if (new URLSearchParams(location.search).has('route')) {
    const { default: App } = await import('./app')
    root.render(<React.StrictMode><App /></React.StrictMode>)
  } else if (route === '/' && !isStorefrontHost) {
    if (await resolveStorefrontHost()) {
      const { default: HojaStorefront } = await import('./storefront')
      root.render(<React.StrictMode><HojaStorefront /></React.StrictMode>)
    } else {
      const { default: Landing } = await import('./landing')
      root.render(<React.StrictMode><Landing /></React.StrictMode>)
    }
  } else if (route === '/signup') {
    const { default: Signup } = await import('./signup')
    root.render(<React.StrictMode><Signup /></React.StrictMode>)
  } else if (route === '/login') {
    const { default: HojaLogin } = await import('./login')
    root.render(<React.StrictMode><HojaLogin /></React.StrictMode>)
  } else if (route === '/reset-password') {
    const { default: HojaPasswordReset } = await import('./password-reset')
    root.render(<React.StrictMode><HojaPasswordReset /></React.StrictMode>)
  } else if (route === '/verify') {
    const { default: Verify } = await import('./verify')
    root.render(<React.StrictMode><Verify token={verificationToken} /></React.StrictMode>)
  } else if ((import.meta.env.DEV && route === '/storefront') || route.startsWith('/shop/') || route.startsWith('/products/') || isStorefrontHost) {
    const { default: HojaStorefront } = await import('./storefront')
    root.render(<React.StrictMode><HojaStorefront initialData={ssrStorefront} /></React.StrictMode>)
  } else {
    const { default: App } = await import('./app')
    root.render(<React.StrictMode><App /></React.StrictMode>)
  }
}

void renderRoute()
