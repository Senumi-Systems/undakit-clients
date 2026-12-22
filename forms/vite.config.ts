import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

const engineTarget = process.env.VITE_ENGINE_URL ?? 'http://localhost:8001'
const cloudTarget = process.env.VITE_CLOUD_URL ?? 'http://localhost:8081'

function engineCookies(raw: string | undefined, site: string): string {
  const allowed = new Set(['undakit_sid', 'undakit_csrf'])
  const cookies = (raw ?? '').split(';').map((cookie) => cookie.trim()).filter((cookie) => {
    const separator = cookie.indexOf('=')
    return separator > 0 && allowed.has(cookie.slice(0, separator))
  })
  cookies.push(`undakit_site=${site}`)
  return cookies.join('; ')
}

function tenantProxySite(req: { url?: string; headers: Record<string, string | string[] | undefined> }): void {
  const match = req.url?.match(/^\/s\/([^/]+)\/api(?:\/|$)/)
  if (match) {
    try {
      req.headers['x-undakit-proxy-site'] = decodeURIComponent(match[1])
    } catch {
      // Engine will reject an invalid tenant path; never guess or fall back to a cookie tenant.
    }
    return
  }
  if (!req.url || !/^\/s\/[^/]+(?:\/|$)/.test(req.url)) return
  const queryIndex = req.url.indexOf('?')
  req.url = `/${queryIndex >= 0 ? req.url.slice(queryIndex + 1) : ''}`
}

function tenantProxySitePlugin() {
  return {
    name: 'hoja-tenant-proxy-site',
    configureServer(server: { middlewares: { use: (handler: (req: { url?: string; headers: Record<string, string | string[] | undefined> }, res: unknown, next: () => void) => void) => void } }) {
      server.middlewares.use((req, _res, next) => { tenantProxySite(req); next() })
    },
    configurePreviewServer(server: { middlewares: { use: (handler: (req: { url?: string; headers: Record<string, string | string[] | undefined> }, res: unknown, next: () => void) => void) => void } }) {
      server.middlewares.use((req, _res, next) => { tenantProxySite(req); next() })
    },
  }
}

export default defineConfig({
  plugins: [react(), tenantProxySitePlugin()],
  server: {
    proxy: {
      '/s/': {
        target: engineTarget,
        changeOrigin: false,
        ws: true,
        rewrite(path) {
          return path.replace(/^\/s\/[^/]+(?=\/api(?:\/|$))/, '')
        },
        configure(proxy) {
          proxy.on('proxyReq', (proxyReq, req) => {
            const site = req.headers['x-undakit-proxy-site']
            if (typeof site === 'string' && site) proxyReq.setHeader('Cookie', engineCookies(req.headers.cookie, site))
          })
        },
      },
      '/api/cloud': { target: cloudTarget, changeOrigin: true },
      '/api': { target: engineTarget, changeOrigin: true },
    },
  },
})
