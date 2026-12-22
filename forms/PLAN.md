# Hoja implementation plan

The product and technical decisions are in [PRODUCT_SPEC.md](./PRODUCT_SPEC.md). This plan is organized around Hoja as a standalone Cloud product that provisions a dedicated Engine tenant.

## One end-to-end outcome

A new customer signs up from Hoja, completes the product-specific setup, gets a dedicated Cloud/Engine tenant with the Hoja baseline installed, securely lands in that tenant, publishes a form, receives an anonymous response, and reviews/exports it. An unrelated Engine tenant is never used or mutated.

## Phase A — Cloud and product contract

- Confirm Hoja plan, usage units, data region, retention, and tenant URL strategy.
- Persist product identity and validated Hoja use-case, starter, and team-size choices on the durable Cloud provisioning job.
- Configure the trusted Hoja verification origin and product-bound one-time handoff.
- Define secure Cloud-to-Hoja handoff and a permitted product return target.
- Gate: idempotent test signup creates a baseline Engine tenant, preserves setup choices through retries, and denies cross-product handoff.

## Phase B — Hoja onboarding

- Replace the existing-Engine-session entry with Hoja-branded onboarding.
- Collect only owner/account, organization/workspace, use-case, starter setup, and supported locale/region data.
- Send identity and tenant lifecycle data through Cloud; do not call Engine management APIs from the browser.
- Show verification, provisioning, timeout, retry, and recovery states truthfully.
- Gate: fresh test account reaches only its newly provisioned Hoja tenant.

## Phase C — Tenant baseline and form authoring

- Apply the Hoja foundation once per tenant and persist workspace setup in Engine.
- Keep forms/question schemas as versioned view configuration.
- Replace one-DocType-per-form submission storage with Engine-owned form-scoped persistence and APIs.
- Gate: a workspace can draft, preview, and publish a form without creating a customer-facing DocType per form.

## Phase D — Respondent and owner value

- Resolve public links only to active views and submit through server-validated Engine APIs.
- Add tenant/form-scoped response inbox, detail, export, and opened/started/submitted aggregates.
- Gate: anonymous response is visible only to an authorized owner in the same dedicated Hoja tenant.

## Phase E — Release hardening

- Test cross-tenant access, session expiry, invalid handoff, signup retries, provision failures, public abuse, retention/deletion, CSV injection, and analytics privacy.
- Test responsive and accessible onboarding, builder, respondent, and response views.
- Verify backup/restore, monitoring, plan enforcement, package pinning, and support recovery.
- Gate: disposable Cloud + Engine E2E passes from signup through first response.

## Focus rules

- The signup-to-first-response journey is the only `Now` scope until it passes end to end.
- Add a feature only when it advances activation, trust, response usefulness, or the confirmed billing model.
- Keep discovery bounded; settle Cloud, Engine, and Forms contracts before parallel implementation.
- Do not call fixture-based client tests a live provisioning test.

## Done

- Hoja signup creates a Cloud customer and dedicated Engine tenant through durable server-side provisioning.
- Hoja use-case/setup data survives reload and is available to the provisioned tenant.
- The customer can safely resume or retry provisioning and reaches the matching tenant.
- A public form can be published and receive a validated anonymous response.
- Owners can review/export their form responses and see privacy-safe funnel counts.
- No per-form billable DocType is created; usage aligns to the agreed Hoja plan.
- Cross-tenant and full-stack disposable-tenant E2E checks pass.
