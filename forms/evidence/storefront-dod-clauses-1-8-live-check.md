# Storefront DoD: clauses 1–8 and regressions 51–53

Observed 2026-12-25 UTC. Live requests used no cookies or credentials. The live checks used `HojaDiscoverabilityAudit/1.0`; the exact crawl command was `python3 scripts/crawl-published-store.py https://airtime.mradiafrica.com/`.

## Live published host result

Cloud's public resolve endpoint returned `slug=airtime`, `tenant_id=site-1798117355450709919`. The public Engine records for that tenant are present: settings identify “Credit Shop”; the published product is “Safaricom Credit”, product ID `product-1798119311550`, with option “Bamba 100” priced at 95. This confirms the live store data exists.

The published hostname is still serving the old static SPA shell for store paths. Each of these returned HTTP 200, `text/html`, 405 bytes, with `<title>Hoja by Undakit</title>` and no product name/price:

| URL | Live result |
|---|---|
| `https://airtime.mradiafrica.com/` | 200 generic SPA shell |
| `https://airtime.mradiafrica.com/robots.txt` | 200 generic SPA HTML, not `text/plain` |
| `https://airtime.mradiafrica.com/sitemap.xml` | 200 generic SPA HTML, not XML |
| `https://airtime.mradiafrica.com/products/safaricom-credit--product-1798119311550` | 200 generic SPA shell |
| `/products/not-real--x`, `/definitely-missing`, `/products/missing--none` | each 200 generic SPA shell |

The live crawl retrieved the home response as 200 but found no product links in the HTML (`NO_PRODUCT_LINKS_IN_HTML`). The response had no store-specific social preview tags. This is consistent with an old build still being deployed; it is not evidence that the current local renderer is live.

## Clause status

| Clause | Current local container | Live published host |
|---|---|---|
| 1. Store-specific title, description, canonical in initial response | Pass: renderer smoke inspects store-specific metadata | Fail: generic Hoja title, no store-specific metadata |
| 2. First product names and prices in initial HTML | Pass: home HTML contains Safaricom Credit and KSh 95 | Fail: neither appears in live HTML |
| 3. Stable absolute product URL and detail HTML | Pass: direct URL returns option, price, availability | Fail: actual public product URL returns generic SPA shell |
| 4. Store/product Open Graph identity | Pass locally: store/product OG tags and product-specific fallback SVG | Fail live: generic shell, no store/product OG tags |
| 5. Real `/robots.txt` response | Pass locally: 200 `text/plain` with per-store sitemap URL | Fail live: 200 `text/html` SPA |
| 6. Real `/sitemap.xml` response | Pass locally: 200 XML with absolute home and product URLs | Fail live: 200 `text/html` SPA |
| 7. Branded real 404s for three missing paths | Pass locally: three 404 HTML responses with store name | Fail live: all three return 200 generic SPA |
| 8. Crawlability and recorded crawl | Pass locally only: smoke crawler follows a homepage product link and parses name and price from the direct detail HTML | Fail live: actual audit crawler receives generic home HTML and finds no product link; no successful live product crawl |
| 51. No SPA 200 for a missing published-store path | Pass locally; fail live for all three paths | Fail |
| 52. No generic app title/image as store/product identity | Pass locally in rendered store/product responses | Fail live for title; deployed response is generic app shell |
| 53. No business-type/product-position artwork as missing-image fallback | Pass locally: generated store/product-specific SVG; app uses neutral package fallback | Not assessable on live store because live response has no product render |

## Local evidence

Run `bash scripts/smoke-published-storefront-container.sh`. Latest run passed: app/apex retain SPA, published-root and direct product HTML return 200, robots and sitemap have the correct types, three missing paths return branded 404s, and generated preview SVG is product/store-specific. The included crawler followed the product URL and parsed “Safaricom Credit” and “KSh 95”. Chromium also verified the custom-domain product route after React starts and the branded 404 remains visible.

Renderer tests: `bun x vitest run server/storefront-renderer.test.mjs` — 9/9 passed.

## Blocker and next evidence

The live Storefront Settings, Product, and Customer Flow records are available through public APIs, but the production host response has not picked up the current client image/routing config. Until a deployment is completed and these same live HTTP checks pass, clauses 1–8 and regression guard 51 are not satisfied for the live store. A live crawl should be repeated after deployment; no search-engine indexing result is claimed here.
