# Published storefront container smoke

## Command and setup

Run:

```sh
bash scripts/smoke-published-storefront-container.sh
```

This builds the production Docker image, starts a local stub for Cloud hostname resolution and Engine public records, checks response status/content type/body, and runs a Chromium check against a custom domain. The script chooses free local ports and cleans up both the container and fixture.

## Result

Passed on 2026-12-25. The local fixture represents `airtime.mradiafrica.com` and a custom domain (`shop.example.com`).

| Request | Result |
|---|---|
| `app.mradiafrica.com/` | 200, static SPA |
| `mradiafrica.com/` | 200, static SPA |
| `airtime.mradiafrica.com/` | 200, store metadata and first product/price in HTML |
| `shop.example.com/products/safaricom-credit--p1` | 200, direct product detail, option, amount, and availability in HTML |
| `shop.example.com/robots.txt` | 200, `text/plain`, store sitemap directive |
| `shop.example.com/sitemap.xml` | 200, XML listing absolute home and product URLs |
| Three nonexistent paths on `shop.example.com` | 404, store-branded HTML |
| `shop.example.com/_hoja-preview.svg?product=p1` | 200, product/store-specific SVG |

The Chromium check loaded the custom-domain product URL, verified product/option/price after React startup, then loaded a missing product path and verified the branded 404 remained. The browser made no Cloud hostname resolve or Engine public-record request after startup; it used the escaped public-record bootstrap embedded in SSR HTML.

## Files exercised

- `scripts/smoke-published-storefront-container.sh`
- `scripts/verify-published-storefront-container.py`
- `scripts/fixtures/published-store-api-stub.py`
- `e2e/published-storefront-container.spec.ts`
- `playwright.published.config.ts`

## Evidence limits

This is a local stubbed container check. It does not demonstrate live merchant records, production DNS/Cloudflare/Dokploy routing, physical mobile behavior, search-engine indexing, payment callbacks, analytics payloads, or all three real store shapes. Those need separate evidence before the full Definition of Done can be marked satisfied.
