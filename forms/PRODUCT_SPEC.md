# Hoja by Undakit — Product and Engineering Brief

## Product definition

**Hoja is a standalone hosted product for creating public forms, surveys, feedback requests, and onboarding questionnaires.** It competes in the same broad category as Tally and SurveyMonkey while differentiating through an Undakit tenant of its own and a path from submitted answers into operational work.

Hoja is not a feature inside a customer's existing business workspace. A customer's Hoja signup provisions a dedicated Cloud account/workspace and Engine tenant. A tenant the customer already uses for approvals or another Undakit product remains separate.

Product promise: **Ask better questions. Put the answers to work.**

### Positioning

| | Hoja position |
|---|---|
| Initial audience | Small and midsize organizations that need to collect customer feedback, run short surveys, or onboard customers without adopting a large research platform. |
| Core job | Help an owner publish a useful public form quickly, understand response quality and completion, and decide what to do next. |
| Category entry | Simple public forms and surveys with clear response review and basic funnel analytics. |
| Differentiation | Each Hoja customer gets a tenant in Undakit Cloud/Engine. Responses can later connect to Undakit records, approvals, and workflows under tenant policy. |
| Initial wedge | Feedback and onboarding forms with rating/NPS, choice, text, response inbox, CSV, and opened/started/submitted counts. |
| Explicit limit | Do not claim parity with mature research platforms on panel recruitment, complex statistical analysis, or advanced survey programming. |

Treat “Hoja” as the UI and product brand. Keep “form” and “survey” as the names of things customers create. Internal Engine module and API names can remain `Forms` until a separate compatibility change is warranted.

## Product goals and acceptance flow

The first standalone release is complete when a new customer can:

1. Start from Hoja's branded signup/onboarding, without an existing Engine workspace session.
2. Give Cloud the owner identity, organization/workspace name, and account details needed for signup and billing.
3. Select why they need Hoja and choose a suitable starter setup.
4. See provisioning progress and receive a clear recovery path if setup is delayed or interrupted.
5. Land in the Hoja dashboard for the newly provisioned tenant after verification and secure handoff.
6. Create and publish a feedback form, open it anonymously, and submit a response.
7. Review responses and basic opened/started/submitted funnel counts in that Hoja tenant.

Activation target: a new workspace publishes its first form and receives its first response. Track time-to-first-published-form and time-to-first-response; do not send respondent answers into product analytics.

## Onboarding experience

Make onboarding feel like Hoja while letting Cloud remain the authority for accounts, billing, and tenant provisioning. Collect only information that is used to create the account, provision the workspace, configure Hoja, or improve the first-run experience.

### Required information

| Information | Examples | Owner and use |
|---|---|---|
| Account owner name and email | Owner identity | Cloud account, verification, invitations, and support. |
| Authentication choice | Password or supported Cloud sign-in method | Cloud identity. Never send credentials to Engine or store them in Hoja setup metadata. |
| Organization/workspace name | “Acme Research” | Cloud organization and default Hoja workspace display name. |
| Workspace URL/slug | `acme-research` | Cloud tenant alias and the secure tenant-scoped Hoja entry point. Check availability before provisioning. |
| Intended use | Customer feedback, product research, onboarding, event feedback, other | Hoja setup profile, starter templates, and onboarding success measurement. |
| Starter setup | Feedback, onboarding, blank | Selects a published Hoja template/package or seeds the initial form after provisioning. |
| Country/region and locale | Country, language, time zone | Cloud placement/billing where supported, date display, and default workspace locale. Ask only what the configured service needs. |

### Optional, progressively collected

- Brand name, logo, and primary color; offer skip and later editing.
- Respondent defaults such as anonymous responses, optional email collection, and consent text. Use privacy-preserving defaults; do not turn on identity collection without a clear choice.
- First form title and goal. Save it as a draft after provisioning; do not make a public form until the owner publishes it.
- Team invitations, integrations, and custom domains after the owner reaches the dashboard.

Do not request respondent data, marketing contact lists, payment data, or detailed company information during workspace signup unless a defined product feature requires it. Explain why each field is requested and where it is used.

### Onboarding states and copy

- **Welcome:** “Set up your Hoja workspace.” / “Tell us what you want to learn. We’ll prepare a workspace and a useful starting point.”
- **Use case:** “What do you want to ask?” Options: customer feedback, product research, onboarding, event feedback, something else.
- **Workspace:** “Where should your Hoja workspace live?” Collect organization name and available workspace address.
- **Account:** owner name, email, and Cloud-supported authentication.
- **Provisioning:** “Preparing your Hoja workspace” with actual stages, retry/reconcile support, and no false success message before Engine activation is verified.
- **Ready:** “Your Hoja workspace is ready.” Primary action: “Create your first form.” Secondary action: “Explore a starter template.”

Preserve an idempotency key across retries. Do not create a second tenant when a request is retried or a browser refreshes. If verification or provisioning remains pending, explain the state and offer a safe way to resume.

## Data ownership and persistence

### Cloud owns

- Account identity, email verification, authentication, organization membership, billing account, product plan, signup consent, tenant ID, tenant alias, provisioning state, and account-to-tenant relationship.
- Durable signup/provision operations and recovery. A browser must not receive or call Engine management credentials.

### Engine owns per Hoja tenant

- Hoja workspace configuration: display name, locale/time zone, selected use cases, branding, default privacy/respondent settings, and onboarding completion/version.
- Form definitions, question configuration, publish/version state, response records, and tenant-scoped operational audit data.
- Response data and form funnel aggregates. Keep answers separate from behavioral telemetry.

### Form response storage target

Do not create a billable DocType for every form. Prefer an Engine-owned submission store and form-scoped APIs with tenant and route/version keys. Engine derives the tenant and form identity from the resolved public view, validates the configured question schema, and writes the response. Admin list/detail/export APIs enforce tenant and form scope. Usage metering should count the agreed product units, such as submissions and retained storage, rather than charging for internal tables or one schema per form.

The existing prototype stores `answers_json` in a per-form DocType. That is a prototype implementation and is not the target standalone billing model. If migration is needed, preserve existing response records and make legacy reads explicit; never silently drop them.

## Target architecture

```text
Hoja branded web app
  ├─ public acquisition and product-specific onboarding
  ├─ authenticated Hoja dashboard
  └─ anonymous respondent form renderer
          │
          ├─ signup / account / billing / tenant lifecycle
          ▼
Undakit Cloud control plane
  ├─ verifies account and organization
  ├─ creates and bills the Hoja workspace
  ├─ runs durable, idempotent tenant provisioning
  ├─ records the Hoja product and validated onboarding choices
  └─ issues a one-time tenant handoff
          │
          ▼
Undakit Engine tenant (one isolated tenant per Hoja workspace)
  ├─ installed Hoja baseline and workspace profile
  ├─ form definitions and versions
  ├─ secure public submit/read APIs
  └─ form submissions and aggregate analytics
```

Reuse Cloud's existing `/api/cloud/signup`, durable provisioning, and Engine management API. A published Hoja catalog release is not required for the baseline tenant; Cloud stores the Hoja product identity plus validated use case, starter choice, and optional team size on the provisioning job/lead notes. The Hoja dashboard still needs a tenant-owned profile contract to load and apply those preferences after handoff.

Cloud must hand off to the Hoja client using a single-use code, bound to the newly provisioned tenant and a validated return target. Do not reuse the current Engine cookie from an unrelated tenant. Confirm whether Hoja is hosted under the Cloud origin, a configured product origin, or a tenant path before implementation; the handoff exchange must be same-origin/allowlisted and must not expose reusable credentials in the URL.

### Provisioning baseline

Provision one dedicated Engine tenant per Hoja signup through Cloud's durable operation. A package can add a Hoja foundation later; the baseline signup works without a catalog release. The dashboard must load the saved starter choice before claiming it set up the selected form. Optional business integrations should be installed only when selected and supported.

Do not create one Engine tenant per form, and do not let Hoja signup mutate an existing business tenant. The tenant is created once per Hoja customer; forms are configuration within that tenant.

## Security and privacy requirements

### Identity and tenant isolation

- Cloud is the source of truth for signup, account identity, billing, tenant creation, and provisioning status. Engine is the source of truth for tenant data and runtime authorization.
- Provision via Cloud's server-side durable operation. Never put Engine management tokens or tenant database credentials in browser code, local storage, URLs, or logs.
- Bind every dashboard session, form definition, submission, export, and analytics query to the provisioned tenant. A tenant ID supplied by the browser is not an authorization decision.
- Use one-time, short-lived, audience-bound handoff codes; exchange them only at the configured Hoja tenant origin. Validate return paths against an allowlist to prevent open redirects.
- Enforce owner/admin permissions for form authoring, response reading, export, billing, and workspace settings in Engine/Cloud APIs. UI guards are convenience only.
- Add cross-tenant tests for form reads, writes, analytics, exports, and handoff redemption.

### Public forms and abuse controls

- Public read and submission routes resolve a published form in the request tenant; drafts are never public.
- Engine validates question IDs, field names, types, lengths, required values, choices, and payload size against the active form version. Ignore or reject undeclared fields.
- Engine injects trusted tenant/form/version metadata. Never trust a client-supplied tenant ID, route key, form ID, owner, or submission state.
- Rate limit public submissions and analytics, add spam/abuse controls, and support safe origin/embedding rules. Do not make CORS or a hidden form URL the authorization boundary.
- Keep IP addresses and user agents out of long-lived analytics unless a documented security need and retention policy require them. Funnel events contain counts and opaque short-lived dedupe keys, never answer values or direct identifiers.
- Escape respondent content in inbox/detail/export views. Mitigate spreadsheet formula injection in CSV values.

### Data governance

- Publish clear privacy copy for respondent data collection and retention.
- Provide workspace-level export and deletion/retention controls before launch if the service stores personal information.
- Document where account data and form responses are stored and which support roles can access them.
- Capture consent and terms version during Cloud signup; keep marketing consent separate and optional.
- Redact passwords, cookies, one-time tokens, response values, and sensitive setup fields from logs and telemetry.

### Reliability and operational security

- Signup, provisioning, package application, and handoff must be idempotent and recoverable after timeout, browser close, duplicate request, or worker restart.
- Show Cloud's actual provisioning state. Do not report “ready” until Cloud verifies the Engine tenant and Hoja package are active.
- Define rate limits, quotas, alerting, backups, migration, restore, data deletion, and support recovery runbooks.
- Pin the exact Hoja package release applied to each tenant and preserve an audit trail of changes.

## Billing and packaging

Treat Hoja as a Cloud product with an explicit plan, tenant lifecycle, usage policy, and support route. A reasonable initial meter is published workspaces/seats plus submitted responses or retained response storage. Keep the first plans simple and publish limits before checkout.

Do not make a customer pay for an Engine DocType every time they create a form. Internal storage tables are implementation details; meter customer-visible usage at product level. Before launch, agree on free/trial allowance, response cap, retention, overage behavior, export availability, and what happens when a limit is reached. The spec makes no price claims until Cloud pricing and billing capabilities confirm them.

## MVP roadmap and gates

### Gate 1 — Product and Cloud contract

- Agree on Hoja plan/usage units and required onboarding fields.
- Persist Hoja product identity and validated setup on the durable Cloud provisioning job; a catalog package is optional for the baseline tenant.
- Configure the trusted Hoja verification origin and product-bound one-time handoff.
- Gate: an idempotent signup creates a baseline Engine tenant and cannot hand the owner into another product's tenant.

### Gate 2 — Dedicated tenant onboarding

- Build Hoja-branded onboarding screens for account, workspace, use case, and starter setup.
- Connect to Cloud signup and verification. Persist setup through a server-validated Cloud/Engine contract.
- Load the saved starter choice into the new Engine tenant and open the chosen first-form flow.
- Show provisioning stages and safe retry/reconciliation.
- Gate: a new account lands in a new Hoja tenant; a pre-existing approvals tenant is neither selected nor mutated.

### Gate 3 — Hoja workspace baseline

- Apply an optional Hoja package once, install safe defaults, and load the workspace profile.
- Create/preview/publish the starter form; public URL resolves only after activation.
- Gate: the baseline creates no per-form billable DocTypes.

### Gate 4 — Responses and owner value

- Use the Engine-owned shared submission store and tenant/form-scoped read/detail/export APIs.
- Add opened/started/submitted aggregates with no answer data in telemetry.
- Gate: anonymous response is persisted in the new tenant, visible only to authorized Hoja owners, exportable, and isolated from another tenant.

### Gate 5 — Launch readiness

- Verify responsive/keyboard/screen-reader basics and failure states.
- Exercise signup retry, email verification, provisioning failure/recovery, session expiry, tenant mismatch, draft access, and response abuse paths.
- Finalize plan limits, privacy/retention copy, support flow, backups, and operational dashboards.
- Gate: full browser journey passes against a disposable, freshly provisioned Cloud + Engine tenant.

Do not broaden question types or integrations until the standalone onboarding-to-first-response journey works end to end.

## Product success and go-to-market

### Product metrics

- Signup completion and verification completion.
- Provisioning success, duration, and recovery rate.
- Workspace activation: first form drafted, published, and first response received.
- Time from signup to first published form and first response.
- Form open-to-start and start-to-submit conversion.
- Week-one return to review responses; workspace retention and paid conversion once plans exist.
- Support tickets and failed/abandoned onboarding by step.

Do not use response contents as product analytics. Measure events and counts only.

### Market strategy

1. **Launch with a narrow promise.** Lead with feedback and onboarding forms for teams already doing customer or community work; support surveys through the same core builder.
2. **Use Undakit distribution without hiding standalone identity.** Give Hoja its own product page, logo/wordmark, onboarding, dashboard entry, support copy, and Cloud catalog listing. Share Cloud account and security infrastructure.
3. **Sell the connected outcome.** Hoja collects input; Undakit can help a team route that input into records and workflows. Treat integrations as a follow-on differentiator, not a launch requirement.
4. **Validate with design partners.** Watch real owners build and publish a form, then review whether responses and funnel data answer their question. Use findings to prioritize conditions, embeds, and advanced reporting.
5. **Make trust visible.** Explain that each Hoja workspace has its own tenant, responses are permissioned, and public forms do not expose the admin workspace.
6. **Avoid broad competitor claims.** Market a focused alternative for teams who want a straightforward form-to-action workflow; do not claim to replace every SurveyMonkey research feature.

### Launch copy

**Product name:** Hoja by Undakit

**Landing hero**

> Ask better questions. Put the answers to work.
>
> Create feedback forms, surveys, and onboarding questionnaires. Share them anywhere, understand where people drop off, and keep every response in your own Hoja workspace.

Primary CTA: **Create your Hoja workspace**

Secondary CTA: **See how Hoja works**

**Feature statements**

- Start with a thoughtful feedback or onboarding template.
- Publish a mobile-ready link in minutes.
- Review answers and export the data your team needs.
- See opens, starts, and submissions without putting answer text into behavioral analytics.
- Keep your Hoja workspace separate from your other business workspaces.

**Signup heading:** “Set up your Hoja workspace”

**Signup helper:** “Choose what you want to learn. We’ll prepare a private workspace and a useful starting point.”

**Provisioning:** “Preparing your Hoja workspace”
**Success:** “Your workspace is ready. Let’s create your first form.”

These are proposed claims. Before launch, verify “private workspace,” data location, analytics behavior, and any response limits against the deployed implementation and policy.

## Decisions to confirm before build

These product decisions affect Cloud contracts and customer expectations; keep them visible rather than burying them in implementation:

1. Hoja plan and meter: seats, submissions, retained storage, or a combination.
2. First supported market/region and required locale/time-zone behavior.
3. Whether the first version supports custom branding and respondent email collection.
4. Response retention and deletion defaults.
5. Product URL strategy: Hoja domain with a tenant path, a tenant subdomain, or both.
6. Whether setup choices are only defaults or also install optional Engine packages.

## Current implementation gap

The `forms/` client has Hoja signup, password login, email verification, and audience-bound handoff. Cloud durably records the Hoja product ID and validated onboarding choices in provisioning job data/lead notes. The new Engine tenant does not yet load those choices into a tenant-owned Hoja profile or use the starter choice to preselect the first form. Engine now has shared form response storage and owner APIs; the client integration and live Cloud-to-Engine journey still need verification.

The prototype E2E uses a controlled Engine fixture. The running preview on port 8011 was observed to be a separate Engine runtime and is not evidence of this source's Cloud provisioning contract. A disposable Cloud + Engine tenant test is a release gate.

## Existing contract references

- Cloud signup UI posts `/api/cloud/signup` with owner name/email/password, organization name, and template selection, then uses Cloud authentication handoff to open a workspace. Hoja needs a supported product return target and persisted Hoja setup fields.
- Cloud's provisioning layer uses durable Engine tenant operations and applies a selected package. Hoja should use this control-plane path rather than direct browser-to-Engine tenant creation.
- Engine public forms currently resolve a published view and write through `HandlePublicCreate` to the view's source DocType. Hoja's target submission API/store must preserve Engine validation and tenant checks without one customer-facing DocType per form.
