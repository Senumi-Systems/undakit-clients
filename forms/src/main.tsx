import React from 'react'
import { createRoot } from 'react-dom/client'
import App from './app'
import Signup from './signup'
import HojaLogin from './login'
import Verify from './verify'
import './style.css'

const route = location.pathname.replace(/\/$/, '')
let verificationToken = ''
if (route === '/verify') {
  verificationToken = new URLSearchParams(location.hash.slice(1)).get('token') || ''
  history.replaceState(null, '', `${location.pathname}${location.search}`)
}
createRoot(document.getElementById('root')!).render(<React.StrictMode>{route === '/signup' ? <Signup /> : route === '/login' ? <HojaLogin /> : route === '/verify' ? <Verify token={verificationToken}/> : <App />}</React.StrictMode>)
