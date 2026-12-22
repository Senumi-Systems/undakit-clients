# Hoja ↔ Cloud ↔ Engine contract map

This map separates current capabilities from the target standalone product flow. Do not treat the prototype's existing-tenant flow as Hoja onboarding.

| Capability | Current state | Target requirement |
|---|---|---|
| Cloud account signup | Hoja signup validates owner/workspace details, product, use case, starter choice, and optional team size. Cloud durably stores product identity and setup choices on the provisioning job/lead notes. | Load saved choices into a tenant-owned Hoja profile and apply the selected starter flow. |
| Tenant provisioning | Cloud provisions a baseline Engine tenant without requiring a catalog release. | Keep provisioning idempotent and ensure an unrelated existing tenant is never selected or mutated. |
| Hoja handoff | Password sign-in and email verification issue a product-bound `hoja` code; Engine accepts the Hoja audience only at the routed tenant. | Deploy the configured same-origin proxy and verify cookie/session behavior against a fresh tenant. |
| Hoja workspace setup | Cloud setup values are durably recorded in provisioning job/lead notes, but the dashboard does not load them yet. | Persist and load the setup profile in the provisioned Engine tenant. |
| Form definition authoring | Engine has authenticated view/config APIs; prototype composes them in the active tenant. | Use only after Cloud handoff establishes the dedicated Hoja tenant session. |
| Public form page and submit | Engine resolves `GET/POST /api/v1/v?route=...`; public submit validates through one tenant-wide `Form Response` DocType and writes answers transactionally to the shared response store. | Complete live verification and migrate legacy per-form records where needed. |
| Response inbox/detail/export | Engine has admin-only tenant/form-scoped list, detail, and CSV export APIs. Export is capped at 5,000 rows and neutralizes spreadsheet formulas. | Connect the Hoja inbox and verify cross-tenant denial in a live tenant. |
| Funnel analytics | Engine stores deduped opened/started aggregates separately; submitted counts come from committed response rows. | Confirm rate limits and retention in deployed configuration. |
| Billing and usage | No Hoja-specific plan or meter contract. | Cloud plan must define submissions/storage/seats and retention/overage behavior. Internal tables and per-form schema creation are not customer-facing billing units. |

## Security contract

- Browser never gets an Engine management credential or decides which tenant is authorized.
- Cloud signup/provisioning and package application are durable, idempotent, and recoverable.
- Handoff is short-lived, single-use, audience-bound, and restricted to configured Hoja origins/paths.
- Engine authorizes every form and response request against the active tenant and owner role.
- Public submissions are validated against the active question schema. Tenant, form, and version identifiers are taken from Engine's resolved view, not trusted from the request body.
- Cross-tenant tests cover form reads, submissions, response lists/details/exports, analytics, and handoff redemption.

## Verification boundary

Forms E2E uses controlled API fixtures. Cloud and Engine tests cover product-bound signup/handoff, shared submission persistence, owner APIs, and analytics. They do not prove the deployed Hoja origin/proxy or a fresh tenant journey. That requires a disposable Cloud + Engine E2E and the 100-seat load rehearsal.
