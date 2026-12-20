# Undakit UI Deployment

Undakit UI is a static React application. Build it with Bun and serve `dist/`
from the same origin as Undakit where possible. Same-origin hosting keeps
cookies, CSRF protection, tenant routing, and API requests predictable.

## Build

```bash
cp .env.example .env.production
bun install --frozen-lockfile
bun run build --mode production
```

The build emits hashed assets, compressed `.br` and `.gz` variants, and
`.vite/manifest.json`. Configure the web server to prefer Brotli, then gzip,
then the uncompressed asset.

An Nginx starting point is provided at `deploy/nginx.conf.example`.

## Dokploy Docker deployment

The root `Dockerfile` builds the app with Bun, then serves the static bundle
from unprivileged NGINX on port `8080`. In Dokploy, choose **Dockerfile** as
the build type, use `Dockerfile` as the path and `.` as the context, then set
the app's exposed port to `8080`.

Set these environment variables to the internal URLs of the Engine and Cloud
services on the same Dokploy network (origins only, no path suffix):

```text
UNDAKIT_ENGINE_URL=http://<engine-service>:8000
UNDAKIT_CLOUD_URL=http://<cloud-service>:8081
```

The container proxies `/api` to Engine and `/api/cloud` to Cloud, including
WebSocket and server-sent event traffic. Path-selected tenant requests such as
`/s/<site>/api/...` are routed to Engine with the tenant path removed and the
tenant host/cookie set. Use Dokploy's domain routing to expose the container;
do not publish the Engine or Cloud ports publicly just for the frontend.

The Docker image is built with no production API secrets. Runtime API
credentials and provider keys remain in Undakit's server-side secret store.

## Runtime configuration

The generated `index.html` contains embedded defaults. A deployment can
replace the `undakit-runtime-config` JSON script or set
`window.__UNDAKIT_UI_CONFIG__` before the application bundle loads. Do not put
secrets in Vite variables or runtime configuration; API keys belong in Undakit's
server-side secret store.

## SPA and 404 rules

Application routes must rewrite to `index.html`, including tenant routes such
as `/s/cake.demo.local/workspace`. API routes must not be rewritten. Configure
the web server's final error handler to serve `404.html` with an actual HTTP
404 status when the request is not an application route.

## Multiple instances

Two development frontends can run against one Undakit backend on different ports:

```bash
bun run dev -- --port 5173
bun run dev -- --port 5174
```

For development tenancy, use URLs such as
`http://localhost:5173/s/cake.demo.local/workspace`. The frontend scopes API and realtime requests to
`/s/cake.demo.local/api/...`; the Vite proxy derives the upstream `Host`
header from that path. Tenant selection is intentionally path-based in the
standalone frontend; host-based proxy overrides are not supported.

Production deployments should use same-origin reverse proxying instead of
exposing backend URLs in the browser. If a standalone deployment uses an
absolute `apiBaseUrl` or `realtimeBaseUrl`, the gateway is responsible for
tenant selection through the hostname or authenticated session.

When Chrome is available, run the smoke checks against a running deployment:

```bash
UNDAKIT_UI_URL=http://localhost:5173 bun run test:smoke
```
