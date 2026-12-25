# Storefront DoD: live clauses 1–8 and regressions 51–53

Observed 2026-12-25 (UTC, after Forms deployment `26ddf5e`). Requests were read-only and used no cookies or credentials. The crawler used `HojaDiscoverabilityAudit/1.0`; command: `python3 scripts/crawl-published-store.py https://airtime.mradiafrica.com/`.

## Live published host

Public Cloud resolution maps `airtime.mradiafrica.com` to tenant `site-1798117355450709919`. Public store records identify “Credit Shop” and one published product, “Safaricom Credit”, with option “Bamba 100” priced at KSh 95.

| Request | HTTP / type | Observed result |
|---|---|---|
| `/` | 200 `text/html; charset=utf-8` | Server-rendered “Credit Shop”, description and HTTPS canonical; first product name and KSh 95 are in the HTML. OG title, description, URL and store-specific SVG image are present. |
| `/products/safaricom-credit--product-1798119311550` | 200 `text/html; charset=utf-8` | Server-rendered product title, description, options, KSh 95 price and HTTPS canonical; product OG tags and generated product-specific SVG image. |
| `/robots.txt` | 200 `text/plain; charset=utf-8` | Plain text with `Sitemap: http://airtime.mradiafrica.com/sitemap.xml`. |
| `/sitemap.xml` | 200 `application/xml; charset=utf-8` | XML lists absolute homepage and product URLs on `airtime.mradiafrica.com`. |
| `/products/not-real--missing` | 404 `text/html; charset=utf-8` | Store-branded not-found response. |
| `/not-a-real-page` | 404 `text/html; charset=utf-8` | Store-branded not-found response. |
| `/unknown/deep/path` | 404 `text/html; charset=utf-8` | Store-branded not-found response. |
| `/_hoja-preview.svg?product=product-1798119311550` | 200 `image/svg+xml; charset=utf-8` | Generated image title identifies “Safaricom Credit | Credit Shop”. |

Googlebot requests to the homepage and product URL received the same server-rendered HTML. The recorded crawler followed the product link from the homepage and parsed the product name and price from the product response:

```text
200 text/html; charset=utf-8 https://airtime.mradiafrica.com/ title='Credit Shop'
200 text/html; charset=utf-8 https://airtime.mradiafrica.com/products/safaricom-credit--product-1798119311550 title='Safaricom Credit | Credit Shop' name_in_html=True price_in_html=True
```

## Clause result

- **Pass live for the Airtime store:** 1, 2, 3, 4, 5, 6, 7, 8, 51, and 52.
- **Pass locally; live visual check still needed:** 53. The real Airtime product’s missing-image experience has not been recorded on a physical phone.
- This only proves the live Airtime shape. It does not prove the bakery-like or multi-category store shapes, physical-device behavior, indexing in a search engine, payment outcomes, or analytics reporting.

## Local implementation evidence

`bash scripts/smoke-published-storefront-container.sh` builds the production container and verifies the app/apex SPA routes, store and custom-domain product SSR, product metadata, robots, sitemap, three branded 404s, preview SVG and a crawler that follows and parses a product. Chromium verifies the custom-domain product URL after client startup. The local container uses deterministic stub records.
