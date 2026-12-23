import React from 'react'
import { createRoot } from 'react-dom/client'
import App from './app'
import Signup from './signup'
import HojaLogin from './login'
import Verify from './verify'
import HojaStorefront from './storefront'

const route = location.pathname.replace(/\/$/, '')
const storefrontLabels = new Set(['app', 'api', 'admin', 'auth', 'cdn', 'dashboard', 'help', 'status', 'www'])
const hostParts = location.hostname.toLowerCase().split('.')
const isStorefrontHost = hostParts.length === 3 && hostParts[1] === 'hoja' && hostParts[2] === 'app' && !storefrontLabels.has(hostParts[0])
let verificationToken = ''
if (route === '/verify') {
  verificationToken = new URLSearchParams(location.hash.slice(1)).get('token') || ''
  history.replaceState(null, '', `${location.pathname}${location.search}`)
}
createRoot(document.getElementById('root')!).render(<React.StrictMode>{route === '/signup' ? <Signup /> : route === '/login' ? <HojaLogin /> : route === '/verify' ? <Verify token={verificationToken}/> : (import.meta.env.DEV && route === '/storefront') || route.startsWith('/shop/') || isStorefrontHost ? <HojaStorefront /> : <App />}</React.StrictMode>)
