# Hoja storefront foundation

## Ownership

Hoja is a separate Forms client. It owns customer storefront rendering, product discovery, cart/request UI and customer confirmations. Undakit web remains the authenticated back office for tenant DocTypes, records, roles and reporting. Engine owns tenant-scoped DocType schemas, record permissions, validation and public projections. Cloud owns tenant provisioning and storefront hostname lifecycle. The customer-facing business name and logo are tenant data; “Hoja” is only the platform identity in application chrome.

## Storefront data in Engine DocTypes

The storefront reuses Engine's generic resource APIs instead of adding a second bespoke CRUD contract:

- `Storefront Settings` stores the business name/type, logo, brand colour, public hero copy, contact details, policies and publication status.
- `Storefront Product` stores a stable product ID, name, description, image, pack-size JSON, availability, order and publication status.
- `Customer Flow` stores a stable flow ID, version, type, title, customer fields, confirmation content and publication status.

The `small-business` Engine pack defines these schemas. Staff reads and writes use `/api/v1/resource/:doctype`; customer reads use `/api/v1/public/resource/:doctype`. Public access is explicitly allowlisted and filtered to `status = published`. Product and flow snapshots stay in tenant records. Host resolution must come from the trusted edge mapping; storefront code never chooses a tenant ID.

## Hosting and current limits

Public storefronts are intended for `<slug>.hoja.app`; staff authentication stays on `app.hoja.app` with host-only cookies. A Cloudflare Worker route for `*.hoja.app/*` must serve the separate Forms Pages deployment and route API traffic to Engine with trusted host-to-tenant context. Cloud currently has hostname validation support, but the durable hostname reservation, verification, Worker mapping and recovery path remain to be implemented. Therefore the client currently reports “Engine saved” and does not claim that content is live on a `.hoja.app` hostname.

The old `/api/hoja/v1/*` route proposal has been retired. Engine has no Hoja-specific publish endpoint; Engine's existing DocType APIs are the intended persistence surface. Public order submission, quote workflows and payment state are not implemented as real Engine records yet. Local storefront checkout is a demo and must not be treated as a sale or customer request.

## Business flow direction

Use existing Engine records and workflow features wherever they fit. A dairy order should become a typed Sales Order with server-derived prices, item snapshots and idempotency. A cake submission should become a typed review/request record, then use the existing Sales Quote and Fulfillment patterns. A request must not create a sale until staff accepts and quotes it. New flow types should use additional tenant DocTypes and Engine workflow configuration when existing record operations can express them; add small Engine handlers only for rules the generic workflow cannot enforce safely.

## Security boundaries

Engine permissions apply to all staff DocType reads and writes. Public DocType projection only exposes declared public fields, with server-side filters. Prices, totals, customer-supplied state and permissions must be validated by Engine before typed order/request writes. The browser must not select tenants, set payment state, or pass provider secrets. Customer records and uploaded references must remain tenant-scoped. Unknown, inactive or conflicting storefront hosts must fail closed.

## Verification and rollout

The Forms E2E suite verifies responsive dairy and bakery journeys with mocked Engine resource writes. Engine DocType tests verify that storefront public reads expose allowlisted fields and only published records. These tests are not proof of a real tenant journey.

Before live rollout: install/upgrade the storefront DocTypes on existing Hoja tenants; verify tenant roles; wire hostname reservation and Cloudflare routing; persist orders and requests into typed Engine records; build staff order/request review with Undakit web's shared `DataTable`; then verify retries, cross-tenant reads, invalid flow values, host misrouting and payment callbacks on disposable tenants. Only after that configure production wildcard DNS/TLS and recovery mapping.
