# Hoja storefront DoD evidence

Date: 2026-12-25 (Africa/Nairobi)

## Completion statement

**The full DoD is not satisfied yet.** The local implementation and automated checks cover a substantial part of the storefront and payment behavior, but the strict acceptance rule requires observations on three real published store shapes, physical mobile recordings, crawler evidence, verified provider outcomes/callbacks, and event/report exports. Those artifacts are not available in this workspace. No Engine domain workflow was added. Analytics is implemented as a PostHog adapter; no PostHog project key is configured, so no external event/report evidence exists.

The local app is served from `http://localhost:5175`. Changes are local and uncommitted. The public Airtime hostname was probed read-only with Googlebot on 2026-12-25 and is still serving the old SPA (details below), so these local changes are not live there.

## Verification run

- `bun run typecheck` — passed.
- `bun run test` — 4 files, 26 tests passed.
- `bun run test:e2e -- --workers=1 --grep-invert='account menu' e2e/storefront.spec.ts e2e/storefront-checkout-recovery.spec.ts` — 16 tests passed, including search/filter reload and recovery, validation preservation, quantity changes, payment retry, and request/event checks.
- `bun run build` — passed.
- `git diff --check` — passed.
- `bash scripts/smoke-published-storefront-container.sh` — passed. It built the production container and tested static app hosts, stubbed store/custom-domain SSR, product details, robots, sitemap, three branded 404s, and generated preview SVG. Its crawler followed a product link and parsed product name and price. Chromium check passed 1/1.

The container smoke is local and uses stubbed records. It is not proof of production data, DNS/Dokploy behavior, mobile-device rendering, crawler indexing, M-Pesa provider callbacks, or analytics delivery.

## Live Airtime baseline

Read-only HTTP requests to `https://airtime.mradiafrica.com` using a Googlebot user agent returned:

| Path | Status | Content type | Observation |
|---|---:|---|---|
| `/` | 200 | `text/html` | Generic `Hoja by Undakit` title; no product or price in HTML |
| `/robots.txt` | 200 | `text/html` | SPA shell, not robots text |
| `/sitemap.xml` | 200 | `text/html` | SPA shell, not XML |
| `/products/safaricom-credit--p1` | 200 | `text/html` | Generic SPA shell; no product or price |
| `/products/not-real--missing` | 200 | `text/html` | SPA shell for a missing product |
| `/unknown-do-not-exist` | 200 | `text/html` | SPA shell for a missing path |

This means clauses 1–8 and regression clauses 51–52 currently fail on the public Airtime domain. The local renderer/container work needs to be deployed and then rechecked against production.

## Clause walkthrough

Status terms: **Local coverage** means code and automated local observations exist, but the complete required evidence package or production observation is missing. **Not demonstrated** means the required behavior/artifact has not been proven. No clause is marked fully satisfied under the specification's evidence rule.

| Clause | Status | Evidence / what remains |
|---:|---|---|
| 1 | Local coverage; live fails | SSR renderer/container fixture puts identity in HTML; public Airtime still has generic title and no store metadata. Need production response proof. |
| 2 | Local coverage; live fails | Stubbed SSR HTML includes first product/price; public Airtime response does not. Need JS-disabled production observation. |
| 3 | Local coverage | Store-scoped product route and direct product detail pass local container/E2E. Need test every real purchasable product on each live store. |
| 4 | Local coverage; live fails | Renderer unit tests and container smoke assert store/product OG title, type, image, and identity under a Googlebot user agent. Public Airtime response has no OG identity. |
| 5 | Local coverage; live fails | Container smoke gets 200 `text/plain` with Sitemap directive. Public `/robots.txt` returns HTML 200. |
| 6 | Local coverage; live fails | Container smoke gets valid XML with absolute home/product URLs. Public `/sitemap.xml` returns HTML 200. |
| 7 | Local coverage; live fails | Container smoke checks three branded 404s. Public Airtime returns shell 200 for three missing paths. |
| 8 | Local coverage; live unproven | Container verifier requests the homepage and product page with a Googlebot user agent and asserts product/price in returned HTML. No production crawler retrieval or indexing report exists. |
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
| 51 | Local coverage; live fails | Three unknown paths return branded 404 in container; public Airtime returns 200 SPA shell. |
| 52 | Local coverage; live fails | Local smoke asserts store/product OG identity under Googlebot; public Airtime still returns generic application HTML without OG identity. |
| 53 | Local coverage | Neutral package fallback tested locally; no actual Airtime visual capture. |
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
