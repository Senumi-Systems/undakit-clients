# Live Airtime baseline — 2026-12-25

Read-only request sample to `https://airtime.mradiafrica.com` with a Googlebot user agent:

| Path | HTTP | Content type | Result |
|---|---:|---|---|
| `/` | 200 | `text/html` | Title `Hoja by Undakit`; no store/product identity or price in initial HTML |
| `/robots.txt` | 200 | `text/html` | Application shell returned |
| `/sitemap.xml` | 200 | `text/html` | Application shell returned |
| `/products/safaricom-credit--p1` | 200 | `text/html` | Application shell returned; product/price absent |
| `/products/not-real--missing` | 200 | `text/html` | Application shell returned for nonexistent product |
| `/unknown-do-not-exist` | 200 | `text/html` | Application shell returned for nonexistent path |

The local SSR/container implementation is not deployed on this public host as of this probe.
