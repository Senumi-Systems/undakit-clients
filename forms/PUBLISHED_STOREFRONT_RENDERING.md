# Published storefront HTML rendering

Published store hostnames are rendered by the Hoja forms container before the
client app starts. Nginx sends non-reserved hostnames to the small Bun renderer;
the renderer asks Cloud to resolve the exact hostname, then reads the published
`Storefront Settings`, `Storefront Product`, and `Customer Flow` records through
Engine's existing tenant-scoped public resource API. It does not add storefront
endpoints or business workflows to Engine.

## Responses

- `GET /` returns store-specific title, description, canonical and Open Graph
  metadata, plus product names, option prices and availability in the initial
  HTML.
- `GET /products/{slug}` uses the shared
  `storefrontProductPath()` / `storefrontProductSlug()` helper and returns the
  product's detail metadata, options, price and availability.
- `GET /robots.txt` returns `text/plain` with a store-specific sitemap URL.
- `GET /sitemap.xml` returns XML with the store home and each published product.
- Unknown paths for a Cloud-resolved store return an HTML 404 branded with that
  store. A hostname Cloud does not resolve is returned to Nginx as an internal
  miss; Nginx then serves the normal Hoja SPA, preserving app and marketing
  hosts.
- Product social previews use the merchant's product image when present. If
  absent, `/_hoja-preview.svg` generates a store/product-specific SVG. The home
  page uses its merchant logo or a store-specific SVG.

The HTML server markup currently lives in `#root`; the existing client bundle
also embeds an escaped `application/json` bootstrap containing only the records
already exposed through those public APIs. `main.tsx` parses that payload and
passes it to the storefront component, which renders from it without an extra
Cloud or Engine data fetch. The SPA still replaces the static markup when React
starts, so the visual transition is not hydration; the direct custom-domain
product route and data reuse are covered by the container Chromium smoke test.

## Runtime configuration

The container needs `UNDAKIT_CLOUD_URL` and `UNDAKIT_ENGINE_URL`. The Engine
public reads are scoped with `/s/{tenant_id}/api/v1/public/resource/...` and
forward the public host/protocol for public image URLs. Store data is cached in
memory by hostname for 20 seconds by default, bounded to 256 hosts. Set
`HOJA_STOREFRONT_CACHE_TTL_MS` to adjust the short cache window. A redeploy
clears it; no invalidation endpoint is required for the current publication
model.

## Hosting boundary

Engine is deliberately API-only. Its path router dispatches `/s/{site}/api/...`
and returns 404 for other path-based requests. The public resource API already
enforces each DocType's configured public field allowlist and publication
filters. Store HTML, custom-domain host routing, robots/sitemap, and branded
page-not-found behavior stay in the Hoja hosting/client layer.

Unknown hosts that are not published are not treated as stores; they retain the
normal SPA fallback. The Nginx reserved-host list must be updated if the product
adds another fixed application hostname. Custom domains are sent to Cloud for
resolution, and only a successful published-store resolution switches them to
storefront HTML.

## Container smoke

Run `bash scripts/smoke-published-storefront-container.sh` for the local stubbed
Cloud/Engine and Chromium check. The recorded procedure and result are in
`evidence/published-storefront-container-smoke.md`.
