import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import franken from 'franken-ui/plugin-vite'
import chartExtension from 'franken-ui/extensions/chart'
import path from 'path'
import { readdirSync, statSync, readFileSync, writeFileSync, existsSync } from 'fs'
import { join } from 'path'
import { brotliCompressSync, gzipSync } from 'zlib'
import { devCloudOrigins } from './src/lib/dev-cors-origins.ts'

const cloudProxyTarget = process.env.VITE_CLOUD_URL || 'http://localhost:8081'

function compressionPlugin() {
  const extRe = /\.(js|mjs|json|css|html)$/i
  return {
    name: 'vite:compression',
    apply: 'build' as const,
    enforce: 'post' as const,
    closeBundle() {
      const outDir = path.resolve(__dirname, 'dist')
      if (!existsSync(outDir)) return
      const files: string[] = []
      function walk(dir: string) {
        for (const entry of readdirSync(dir)) {
          const full = join(dir, entry)
          const stat = statSync(full)
          if (stat.isDirectory()) walk(full)
          else if (extRe.test(full)) files.push(full)
        }
      }
      walk(outDir)
      for (const file of files) {
        try {
          const content = readFileSync(file)
          if (content.byteLength < 1024) continue
          const brPath = file + '.br'
          const gzPath = file + '.gz'
          writeFileSync(brPath, brotliCompressSync(content))
          writeFileSync(gzPath, gzipSync(content))
        } catch {
          // skip compression failures
        }
      }
    },
  }
}

function tenantSpaFallback() {
  const handleTenantRequest = (req: any, _res: any, next: () => void) => {
    // Keep tenant API requests on the Undakit proxy; page requests belong to
    // this standalone frontend and must resolve to Vite's index.html.
    if (req.url && /^\/s\/[^/]+\/api(?:\/|$)/.test(req.url)) {
      const match = req.url.match(/^\/s\/([^/]+)/)
      if (match) req.headers['x-undakit-proxy-site'] = match[1]
      next()
      return
    }
    if (req.url && /^\/s\/[^/]+(?:\/|$)/.test(req.url)) {
      req.url = '/'
    }
    next()
  }

  const routeTenantUpgrade = (req: any) => {
    const match = typeof req.url === 'string' && req.url.match(/^\/s\/([^/]+)\/api(?:\/|$)/)
    if (!match) return

    let site: string
    try {
      site = decodeURIComponent(match[1])
    } catch {
      return
    }
    req.headers['x-undakit-proxy-site'] = site
    // Keep the preview/dev host (a loopback host locally). Engine resolves the
    // trusted tenant cookie below instead of requiring local DNS host aliases.
    req.headers.cookie = engineCookies(req.headers.cookie, site)
  }

  return {
    name: 'tenant-spa-fallback',
    configureServer(server: { httpServer?: { prependListener: (event: 'upgrade', listener: (req: any) => void) => void }; middlewares: { use: (handler: (req: any, res: any, next: () => void) => void) => void } }) {
      // Vite handles upgrades before Connect middleware. Set the same tenant
      // Host/cookie as the HTTP proxy path before Vite rewrites /s/:site/api.
      server.httpServer?.prependListener('upgrade', routeTenantUpgrade)
      server.middlewares.use(handleTenantRequest)
    },
    configurePreviewServer(server: { httpServer?: { prependListener: (event: 'upgrade', listener: (req: any) => void) => void }; middlewares: { use: (handler: (req: any, res: any, next: () => void) => void) => void } }) {
      server.httpServer?.prependListener('upgrade', routeTenantUpgrade)
      server.middlewares.use(handleTenantRequest)
    },
  }
}

function engineCookies(raw: unknown, site: string): string {
  const allowed = new Set(['undakit_sid', 'undakit_csrf'])
  const cookies = String(raw || '')
    .split(';')
    .map((cookie) => cookie.trim())
    .filter((cookie) => {
      const separator = cookie.indexOf('=')
      return separator > 0 && allowed.has(cookie.slice(0, separator))
    })
  cookies.push(`undakit_site=${site}`)
  return cookies.join('; ')
}

export default defineConfig({
    plugins: [
      react(),
      franken({ preflight: false, layer: true, extensions: [[chartExtension, {}]] }),
      tailwindcss(),
      tenantSpaFallback(),
      compressionPlugin(),
    ],
  // Root-relative asset paths so the SPA works at any URL prefix
  // (/workspace, /s/airtime/workspace, etc.)
  base: '/',
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
    },
  },
  server: {
    port: 5173,
    // The Cloud portal exchanges one-time handoff codes from its own origin.
    // Vite answers CORS preflights before proxying tenant routes, so explicitly
    // allow credentialed local Cloud requests here (Engine enforces the
    // deployment allowlist in production). Set UNDAKIT_DEV_CLOUD_ORIGINS to add
    // more exact origins to the defaults.
    cors: {
      origin: devCloudOrigins(process.env.UNDAKIT_DEV_CLOUD_ORIGINS),
      credentials: true,
    },
    // Local disposable tenants can run on a dedicated Engine port. Keep the
    // shared Engine as the default, while allowing `VITE_ENGINE_URL` to be
    // selected without changing the frontend source.
    // @ts-ignore Vite exposes env through process in the dev config context.
    proxy: {
      // Match tenant routes only. Vite's string proxy matcher treats `/s`
      // as a prefix, which also captures source modules such as `/src/*`
      // and sends them to the engine instead of serving the frontend.
      '/s/': {
        target: process.env.VITE_ENGINE_URL || 'http://localhost:8000',
        changeOrigin: false,
        ws: true,
        // Path-based tenant API calls need the tenant removed before they
        // reach the engine router; the tenant is carried by the Host header.
        rewrite(path) {
          return path.replace(/^\/s\/[^/]+(?=\/api(?:\/|$))/, '')
        },
        configure(proxy) {
          proxy.on('proxyReq', (_proxyReq, req) => {
            // Vite applies `rewrite` before this hook, so the tenant path is
            // no longer available on req.url. The middleware below carries
            // it in a header that remains available to the proxy request.
            const site = req.headers['x-undakit-proxy-site']
            if (typeof site === 'string' && site.length > 0) {
              // The path-based tenant is authoritative. Replace any stale
              // browser cookie (for example browser-e2e) before Engine's
              // host/cookie consistency check runs.
              _proxyReq.setHeader('Cookie', engineCookies(req.headers.cookie, site))
            }
          })
        },
      },
      // Cloud owns marketplace and tenant package lifecycle endpoints. Keep
      // them same-origin in development while ordinary `/api` requests stay
      // on the engine proxy below.
      '/api/cloud': {
        target: cloudProxyTarget,
        changeOrigin: true,
      },
      // Published catalog reads are public Cloud APIs; keep them same-origin
      // too, without sending them through Engine's general /api proxy.
      '/api/public/catalog': {
        target: cloudProxyTarget,
        changeOrigin: true,
      },
      '/api': {
        target: process.env.VITE_ENGINE_URL || 'http://localhost:8000',
        changeOrigin: true,
      },
    },
  },
  preview: {
    // Keep production-preview UAT on the same tenant API boundary as dev.
    cors: {
      origin: devCloudOrigins(process.env.UNDAKIT_DEV_CLOUD_ORIGINS),
      credentials: true,
    },
    proxy: {
      '/s/': {
        target: process.env.VITE_ENGINE_URL || 'http://localhost:8000',
        changeOrigin: false,
        ws: true,
        rewrite(path) {
          return path.replace(/^\/s\/[^/]+(?=\/api(?:\/|$))/, '')
        },
        configure(proxy) {
          proxy.on('proxyReq', (_proxyReq, req) => {
            const site = req.headers['x-undakit-proxy-site']
            if (typeof site !== 'string' || site.length === 0) return
            _proxyReq.setHeader('Cookie', engineCookies(req.headers.cookie, site))
          })
        },
      },
      '/api/cloud': {
        target: cloudProxyTarget,
        changeOrigin: true,
      },
      '/api/public/catalog': {
        target: cloudProxyTarget,
        changeOrigin: true,
      },
      '/api': {
        target: process.env.VITE_ENGINE_URL || 'http://localhost:8000',
        changeOrigin: true,
      },
    },
  },
  build: {
    outDir: 'dist',
    emptyOutDir: true,
    manifest: true,
    rollupOptions: {
      output: {
        entryFileNames: 'assets/[name]-[hash].js',
        chunkFileNames: 'assets/[name]-[hash].js',
        assetFileNames: 'assets/[name]-[hash][extname]',
        manualChunks(id) {
          if (id.includes('node_modules/react-dom') || id.includes('node_modules/react/')) {
            return 'vendor-react'
          }
          if (id.includes('node_modules/@tanstack/')) {
            return 'vendor-tanstack'
          }
          if (id.includes('node_modules/@base-ui/')) {
            return 'vendor-base-ui'
          }
          if (id.includes('node_modules/lucide-react/')) {
            return 'vendor-icons'
          }
          if (id.includes('node_modules/js-yaml/')) {
            return 'vendor-yaml'
          }
          if (id.includes('node_modules/date-fns/')) {
            return 'vendor-date'
          }
          if (id.includes('node_modules/zustand/')) {
            return 'vendor-state'
          }
          if (id.includes('node_modules/zod/')) {
            return 'vendor-zod'
          }
          if (id.includes('node_modules/@codemirror/')) {
            return 'vendor-codemirror'
          }
          if (id.includes('node_modules/@dnd-kit/')) {
            return 'vendor-dnd'
          }
        },
      },
    },
    // Target modern browsers for smaller output
    target: 'es2020',
    // Don't ship sourcemaps in production
    sourcemap: false,
    // Enable CSS code splitting
    cssCodeSplit: true,
    },
})
