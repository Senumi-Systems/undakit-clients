# Hoja storefront DoD evidence

Date: 2026-12-25 (Africa/Nairobi)

## Completion statement

**The full DoD is not satisfied yet.** The Forms renderer is now deployed, and the live Airtime store passes clauses 1–8 and guards 51–52. The rest of the checklist still requires the other two published store shapes, physical mobile recordings, real payment callbacks, and recorded analytics/report exports. No Engine domain workflow was added. Analytics is implemented as a PostHog adapter; no PostHog project key is configured, so no external event/report evidence exists.

The local app is served from `http://localhost:5175`. The renderer deployment was triggered by commit `26ddf5e` on `main`. Airtime was rechecked after deployment on 2026-12-25; live response evidence is linked below. The sticky-header follow-up is currently local and needs its own deploy before it can be checked live.

## Verification run

- `bun run typecheck` — passed.
- `bun run test` — 4 files, 26 tests passed.
- `bun run test:e2e -- --workers=1 --grep-invert='account menu' e2e/storefront.spec.ts e2e/storefront-checkout-recovery.spec.ts` — 16 tests passed, including search/filter reload and recovery, validation preservation, quantity changes, payment retry, and request/event checks.
- `bun run build` — passed.
- `bun run test:e2e -- --workers=1 --grep 'category-driven store search' e2e/storefront-checkout-recovery.spec.ts` — passed after adding the sticky-header assertion.
- `git diff --check` — passed.
- `bash scripts/smoke-published-storefront-container.sh` — passed. It built the production container and tested static app hosts, stubbed store/custom-domain SSR, product details, robots, sitemap, three branded 404s, and generated preview SVG. Its crawler followed a product link and parsed product name and price. Chromium check passed 1/1.

The container smoke is local and uses stubbed records. It is not proof of production data, DNS/Dokploy behavior, mobile-device rendering, crawler indexing, M-Pesa provider callbacks, or analytics delivery.

## Live Airtime after deployment

Read-only HTTP requests and a crawler retrieval to `https://airtime.mradiafrica.com` after deployment returned:

| Path | Status | Content type | Observation |
|---|---:|---|---|
| `/` | 200 | `text/html; charset=utf-8` | Title `Credit Shop`; store description, HTTPS canonical, first product name and KSh 95 are in initial HTML |
| `/robots.txt` | 200 | `text/plain; charset=utf-8` | Plain text with a sitemap directive |
| `/sitemap.xml` | 200 | `application/xml; charset=utf-8` | XML lists absolute homepage and product URLs on the store hostname |
| `/products/safaricom-credit--product-1798119311550` | 200 | `text/html; charset=utf-8` | Product title, options, price, availability and product OG tags in initial HTML |
| `/products/not-real--missing` | 404 | `text/html; charset=utf-8` | Store-branded missing-product response |
| `/not-a-real-page` | 404 | `text/html; charset=utf-8` | Store-branded missing-path response |
| `/unknown/deep/path` | 404 | `text/html; charset=utf-8` | Store-branded missing-path response |

The post-deployment crawler followed the product link and parsed `Safaricom Credit` and `KSh 95` from its HTML response. Clauses 1–8 and guards 51–52 pass for this live Airtime store. Full evidence is in [the post-deploy HTTP and crawler report](</home/asena/projects/undakit-clients/forms/evidence/storefront-dod-clauses-1-8-live-check.md>). The earlier 405-byte SPA response is preserved as a pre-deployment baseline in [live-airtime-baseline-2026-12-25.md](/home/asena/projects/undakit-clients/forms/evidence/live-airtime-baseline-2026-12-25.md).

## Clause walkthrough

Status terms: **Local coverage** means code and automated local observations exist, but the complete required evidence package or production observation is missing. **Not demonstrated** means the required behavior/artifact has not been proven. No clause is marked fully satisfied under the specification's evidence rule.

| Clause | Status | Evidence / what remains |
|---:|---|---|
| 1 | Pass live for Airtime; other shapes not checked | Live Airtime HTML has store-specific title, description and HTTPS canonical before JavaScript. See post-deploy HTTP report. |
| 2 | Pass live for Airtime; other shapes not checked | Live homepage HTML includes Safaricom Credit and KSh 95. No JavaScript fetch is needed. |
| 3 | Pass live for Airtime; other shapes not checked | The actual Airtime product has a stable absolute URL, and direct request returns product details, price, option and availability. |
| 4 | Pass live for Airtime; other shapes not checked | Googlebot response has store/product-specific OG title, description, URL and generated SVG image. |
| 5 | Pass live for Airtime; other shapes not checked | Live response is 200 `text/plain` with a Sitemap directive. |
| 6 | Pass live for Airtime; other shapes not checked | Live response is XML listing absolute same-host homepage and product URLs. |
| 7 | Pass live for Airtime; other shapes not checked | Three distinct missing product/path requests return store-branded 404s. |
| 8 | Pass live for Airtime; other shapes not checked | Recorded crawler follows a homepage product link and parses product name and price from the returned product HTML. This is a crawler retrieval, not proof of search-engine indexing. |
| 9 | Local coverage | One-product fixtures omit refinement controls; needs an observed published one-product store. |
| 10 | Local coverage | One-product vs category-driven fixtures exercise conditional controls; need proof on corresponding live store shapes. |
| 11 | Local coverage | Category-driven fixture tests actual category navigation; needs real merchant category records and recording. |
| 12 | Local coverage | Empty-result recovery is in storefront test coverage; needs a captured search interaction artifact. |
| 13 | Local coverage | Search fixture covers Safaricom/brand, Bamba/merchant terms, and denomination. Need recorded searches on required live Airtime shape or agreed multi-product shape. |
| 14 | Local coverage | Local fixture matches structured brand/category/search terms; needs live search evidence. |
| 15 | Local coverage | Zero-results recovery behavior is implemented/tested locally; a recorded recovery interaction is missing. |
| 16 | Local coverage | E2E applies search and category together, removes each separately, and checks the remaining refinement. Physical recording is missing. |
| 17 | Local coverage | E2E reloads an active search+category view and confirms the same results. Physical recording is missing. |
| 18 | Local coverage | Generic package fallback is present and tested in Chromium; needs visual evidence on actual Airtime with missing merchant art. |
| 19 | Not demonstrated | Desktop Chromium/emulated view only. No physical mobile recording proving option, total, availability simultaneously visible at 375px. |
| 20 | Local coverage | Product detail copy states selected denomination and amount charged; local test checks amount. Need recorded Airtime surface. |
| 21 | Local coverage | Store-scoped product detail supports options/availability; local fixtures cover variants. Need recordings on Airtime and bakery stores. |
| 22 | Local coverage | Option selection updates displayed amount before add; local E2E checks this. Need physical mobile recording. |
| 23 | Local coverage | Bag is rendered before customer form in checkout and local tests cover order of surfaces; no phone recording. |
| 24 | Local coverage | Local checkout E2E changes quantity while preserving entered name/phone and recalculating the total. Need recorded phone journey. |
| 25 | Local coverage | Known total is labelled Product total, not Estimated; local test covers checkout. Need all three live shapes. |
| 26 | Local coverage | Flow fields use configured helper text; local fixtures cover order/request fields. Need enumeration on all real store shapes. |
| 27 | Local coverage | Fulfilment choice appears before payment review/prompt; local payment E2E covers it. Need recordings across shapes. |
| 28 | Local coverage | Added a browser test that leaves required fulfilment invalid, confirms name and phone remain, and verifies focus stays on the invalid select. Browser-native validation is used; a phone recording is still missing. |
| 29 | Not demonstrated | Analytics events carry field/step counts, but no reported field/step count for each of the three store shapes. |
| 30 | Local coverage | Bag checkout is primary and request entry secondary when cart has items; local UI implementation. Need all-shape recordings. |
| 31 | Local coverage | Starting request from product carries product/option context; local E2E submits and inspects request payload. Need recorded customer journey. |
| 32 | Local coverage | Separate request form and product context are implemented; response expectation and helper text are tested. Need field enumeration and recording. |
| 33 | Local coverage | Request confirmation has reference and configured response expectation; local request tests. Need confirmation capture. |
| 34 | Not demonstrated | Request and order paths/events are distinct in code, but there is no external metrics view or post-submission report proving requests do not increment order conversions. |
| 35 | Local coverage | Payment review shows amount and recipient before prompt; local E2E. Need physical-device screen capture. |
| 36 | Local coverage | Prompt returns pending; verified status changes the state. Local mocked provider E2E covers pending and confirmation. Need real provider evidence. |
| 37 | Not demonstrated | UI has polling and a manual status check, but there is no full pending-period recording over a mobile network. |
| 38 | Local coverage | Timeout copy remains “still checking”; local fake-clock test verifies no definite failure copy. Need recorded timeout on actual provider flow. |
| 39 | Local coverage | Local E2E reloads pending checkout state; no phone recording or real pending attempt evidence. |
| 40 | Local coverage | Local pending/failed/confirmed/request UI includes references and next actions; no recorded evidence for every outcome, especially timed-out provider outcomes. |
| 41 | Local coverage | Purchase reference is created before prompt and displayed in local flows; needs failed/pending production evidence. |
| 42 | Local coverage; spec conflict | Local retry reuses the purchase/order reference. It creates a new Checkout Attempt, as expected for a new payment attempt. Clause 58 says retries must create no second payment attempt, which conflicts with clauses 42–43 and the intended retry model. Resolve the wording or define “payment” as provider charge rather than attempt. |
| 43 | Local coverage | Retry form supports a changed phone on the same order reference; local E2E. Needs recorded retry on device/provider. |
| 44 | Not demonstrated | Local test changes a mocked provider status and checks the same order. It does not simulate a real late callback or inspect real before/after provider attempt records. |
| 45 | Local coverage | Pending/failed views include store contact or return path with reference; needs production screen evidence for each store. |
| 46 | Not demonstrated | Adapter emits the allowlisted events and local E2E observes order/request event payloads. No PostHog key or event export; all ten events have not been observed across all three shapes. |
| 47 | Local coverage | Adapter allowlists non-PII properties; tests inspect local queued events. Need recorded payload inspection from completed real order/request. |
| 48 | Local coverage | Event payload includes flow/journey identity and request/order events are distinct in code. No external recorded data/metrics export. |
| 49 | Not demonstrated | No reconstructed completed, pending, failed, and request event sequences presented from recorded data. |
| 50 | Not demonstrated | No per-store-shape discovery/checkout/request report exists. |
| 51 | Pass live for Airtime; other shapes not checked | Three missing Airtime paths return 404 instead of the app shell. |
| 52 | Pass live for Airtime; other shapes not checked | Live homepage/product OG metadata identifies the store and product and uses generated store/product SVGs. |
| 53 | Local coverage | Neutral package fallback is tested locally; live generated preview SVG returns 200, but its rendered on-page fallback still needs a phone recording. |
| 54 | Local coverage | Product total label replaces Estimated in local checkout; all three live shapes not checked. |
| 55 | Local coverage | Flow choice is hidden with a non-empty bag; local behavior, no all-shape recordings. |
| 56 | Local coverage | Local pending state is distinct from verified success; real provider result evidence missing. |
| 57 | Local coverage | Local timeout state says still being checked; real timeout recording missing. |
| 58 | Not demonstrated; spec conflict | No real retry/late callback/reload inspection. Same conflict with clause 42: an explicit retry creates a new attempt but does not create another order. |
| 59 | Local coverage | Browser E2E verifies valid details remain after invalid fulfilment submission and focus returns to the invalid field. Physical recording is missing. |
| 60 | Local coverage | Event allowlist and local tests show no submitted name/phone in local analytics queue; no real recorded payload audit. |

## Evidence artifacts present

- [Published container smoke report](/home/asena/projects/undakit-clients/forms/evidence/published-storefront-container-smoke.md)
- [SSR/container smoke script](/home/asena/projects/undakit-clients/forms/scripts/smoke-published-storefront-container.sh)
- [Published storefront rendering notes](/home/asena/projects/undakit-clients/forms/PUBLISHED_STOREFRONT_RENDERING.md)
- [Analytics implementation notes](/home/asena/projects/undakit-clients/forms/STORE_FRONT_ANALYTICS.md)
- [Storefront E2E suite](/home/asena/projects/undakit-clients/forms/e2e/storefront.spec.ts)
- [Checkout/request recovery E2E suite](/home/asena/projects/undakit-clients/forms/e2e/storefront-checkout-recovery.spec.ts)
- [Live clauses 1–8 HTTP and crawler audit](/home/asena/projects/undakit-clients/forms/evidence/storefront-dod-clauses-1-8-live-check.md)
- [Analytics adapter tests](/home/asena/projects/undakit-clients/forms/src/storefront-analytics.test.ts)

## Evidence still required to close the DoD

1. Deploy the Forms storefront renderer and verify production hostname routing, then repeat HTTP checks on the actual Airtime store and two other store shapes.
2. Capture the required physical-phone recordings on real mobile networks; no Android/iOS device was attached to this workspace during this run.
3. Record social preview tags and crawler retrieval for home and product URLs, plus production 404, robots and sitemap bodies.
4. Configure a PostHog project key outside source control, exercise both journeys, and export the ten events, personal-data audit, reconstructed sequences and per-shape reports.
5. Run real M-Pesa pending/confirmed/declined/timeout/retry/changed-phone scenarios and a late provider callback; retain order and attempt records before and after.
6. Publish field/step counts and discovery, checkout, and request reports for each shape. The current local browser evidence covers field preservation, not a report. Resolve the clause 42/58 attempt-count contradiction.
