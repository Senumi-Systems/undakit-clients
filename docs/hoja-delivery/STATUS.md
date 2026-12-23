# Hoja storefront delivery checkpoint

## Current state
- Hoja is a separate Forms client. It provides business setup, product/pack editing, flow editing, preview, responsive catalogue/cart and cake-request UI.
- Storefront settings, products and published customer flows are now represented as Engine tenant DocTypes and read/written through Engine's generic resource APIs. Public reads use Engine's allowlisted public-resource API.
- Storefront header branding uses the tenant business name or uploaded logo. Hero heading, description and action are editable in storefront setup.
- The old fixed `/hoja` demo route has been removed from Undakit web so there is one public storefront implementation.
- Engine has no dedicated storefront order/request API; the current public checkout remains a demo path and must not be treated as a real sale. Cloud hostname reservation and trusted hostname-to-tenant routing are also not wired yet.
- RustFS is configured for local Engine file storage through the existing S3-compatible environment variables. The Engine upload endpoint remains session and tenant scoped.

## Verified
- Forms: production build and all 20 Playwright E2E tests pass. Storefront E2E currently mocks Engine resource writes; it verifies that settings, products and flows are sent to generic Engine resource paths.
- Engine: `go test ./internal/doctype ./internal/site` passes; storefront DocTypes expose only allowlisted public fields and filter public reads to published records.
- Cloud: `go test ./internal/provisioning ./internal/app ./internal/config ./internal/controlplane` passes.
- Local Engine and Cloud health endpoints return HTTP 200. RustFS is reachable locally.

## Remaining before a real live storefront release
1. Install/upgrade the new storefront DocTypes in existing Hoja tenants and verify role permissions on generic resource writes.
2. Reserve, verify, rename and disable storefront hostnames in Cloud, then route wildcard Cloudflare traffic through a trusted host-to-tenant mapping.
3. Persist product orders as typed Sales Order records and custom cake requests as typed review/quote records with Engine-owned pricing, validation, idempotency and transitions.
4. Add staff order/request review in Undakit web using its shared `DataTable`, and integrate quote delivery, acceptance and verified payments.
5. Verify host routing and both journeys against disposable tenants, then document production DNS/TLS, preview isolation, rollout and recovery.

Local preview data and mocked E2E writes are not evidence of a live public storefront or persisted customer order.
