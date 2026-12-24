import React from 'react'
import { createRoot } from 'react-dom/client'

const route = location.pathname.replace(/^\/s\/[^/]+(?=\/)/, '').replace(/\/$/, '') || '/'
const storefrontLabels = new Set(['app', 'api', 'admin', 'auth', 'cdn', 'dashboard', 'help', 'status', 'www'])
const hostParts = location.hostname.toLowerCase().split('.')
const isStorefrontHost = hostParts.length === 3 && hostParts[1] === 'hoja' && hostParts[2] === 'app' && !storefrontLabels.has(hostParts[0])
let verificationToken = ''
if (route === '/verify') {
  verificationToken = new URLSearchParams(location.hash.slice(1)).get('token') || ''
  history.replaceState(null, '', `${location.pathname}${location.search}`)
}
const root = createRoot(document.getElementById('root')!)
root.render(<main aria-busy="true" style={{ minHeight: '100vh', padding: '24px', color: '#626b64', font: '13px system-ui, sans-serif' }}>Opening Hoja…</main>)

async function renderRoute() {
  // Public form links may use the tenant root plus ?route=/forms/....
  // They must enter the app's public-form renderer before the marketing
  // landing route handles `/`.
  if (new URLSearchParams(location.search).has('route')) {
    const { default: App } = await import('./app')
    root.render(<React.StrictMode><App /></React.StrictMode>)
  } else if (route === '/') {
    const { default: Landing } = await import('./landing')
    root.render(<React.StrictMode><Landing /></React.StrictMode>)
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
  } else if ((import.meta.env.DEV && route === '/storefront') || route.startsWith('/shop/') || isStorefrontHost) {
    const { default: HojaStorefront } = await import('./storefront')
    root.render(<React.StrictMode><HojaStorefront /></React.StrictMode>)
  } else {
    const { default: App } = await import('./app')
    root.render(<React.StrictMode><App /></React.StrictMode>)
  }
}

void renderRoute()
