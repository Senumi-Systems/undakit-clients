# Hoja by Undakit

Hoja is intended to be a standalone hosted product. See [PRODUCT_SPEC.md](./PRODUCT_SPEC.md) for the product, onboarding, security, Cloud/Engine architecture, billing, roadmap, and launch copy; see [PLAN.md](./PLAN.md) for implementation gates.

Run the current prototype with `bun install`, then `bun run dev`. Set `VITE_ENGINE_URL` when the local Engine is not at `http://localhost:8001`.

**Prototype status:** the client includes Hoja signup, Cloud password sign-in, email verification callback, tenant handoff, and the form workflow. Cloud persists Hoja product identity and validated setup choices in provisioning job data/lead notes, but the dashboard does not yet load those choices as workspace preferences. New forms share one tenant `Form Response` DocType for validation; Engine stores response rows in a shared tenant table and provides owner-only list/detail/export APIs. Historical response records in older per-form DocTypes are not migrated. Controlled E2E fixtures do not verify live provisioning or the deployed reverse proxy.

## Local and production routing

For local development, `VITE_CLOUD_URL` defaults to `http://localhost:8081` and `VITE_ENGINE_URL` defaults to `http://localhost:8001`. Vite proxies `/api/cloud` to Cloud, `/api` to Engine, and tenant-prefixed `/s/:tenant/api/...` requests to Engine. The tenant route `/s/:tenant/forms` stays on the forms app.

The Hoja signup flow requires the updated Cloud source and `UNDAKIT_CLOUD_HOJA_SIGNUP_VERIFY_BASE_URL` to be configured. A previously running Cloud process may not include these changes; restart it from the current Cloud checkout before submitting a local signup.

Production must configure its same-origin reverse proxy to route `/api/cloud/...` to Cloud and `/api/...` plus `/s/:tenant/api/...` to Engine, while serving `/signup`, `/login`, `/verify`, and `/s/:tenant/forms` from this app. Cloud must set `UNDAKIT_CLOUD_HOJA_SIGNUP_VERIFY_BASE_URL` to the public Hoja app origin so verification emails open this `/verify` callback. The callback consumes the URL fragment immediately, verifies with Cloud, exchanges a Hoja-audience handoff code with the tenant Engine, then navigates to `/s/:tenant/forms`. Without that Cloud setting and deployed proxy mapping, the browser routes and mocks alone do not make signup or handoff launch-ready.

## Current Engine integration

- Admin: `GET /api/v1/system/views`, `GET /api/v1/system/views/:name`, `POST /api/v1/system/views`, `PUT /api/v1/system/views/:name`, `POST /api/v1/system/doctype?activate=true`, `POST /api/v1/system/config/versions/:id/activate`.
- Public: `GET /api/v1/v?route=...`, `POST /api/v1/v?route=...`.
- Shared response type: the client creates or verifies the tenant `Form Response` DocType once and binds each form to it. Public submissions use `POST /api/v1/v?route=...` with declared answers, allowlisted URL context, and an opaque, stable session `Idempotency-Key`.
- Responses: authenticated `GET /api/v1/system/forms/responses?route=...&limit=100&offset=0` returns summaries and a total; `GET /api/v1/system/forms/responses/:id?route=...` loads detail; `GET /api/v1/system/forms/responses/export?route=...` returns Engine-generated formula-safe CSV (up to 5,000 rows). Legacy views are rebound to `Form Response` when saved.
- Funnel: anonymous `POST /api/v1/v/forms/analytics?route=...` with `{ event: 'opened'|'started', event_id: '<session UUID>' }`; owner aggregate `GET /api/v1/system/forms/analytics?route=...&from=YYYY-MM-DD&to=YYYY-MM-DD`.

A public form component stores `fields: "answers_json"` and stores its questionnaire in the Engine view component binding `questions` as a JSON string. Shape:

```json
[
  { "id": "q1", "field": "overall_rating", "label": "How was your experience?", "kind": "rating", "required": true },
  { "id": "q2", "field": "reason", "label": "What should we improve?", "kind": "long_text", "required": false }
]
```

Supported kinds are `short_text`, `long_text`, `email`, `phone`, `single_choice`, `multi_choice`, `rating`, and `nps`. Choice questions can include `options: ["Option A", "Option B"]`. Phone answers are stored as `{ "country_code": "KE", "e164": "+254712345678" }`; the respondent can search all supported regions, and the country flag is display-only. The Engine validates the normalized number against the selected region. Email answers are trimmed in the client and syntax-checked by both client and Engine; this does not establish inbox ownership.

Public links can carry `utm_source`, `utm_medium`, `utm_campaign`, `utm_content`, `source`, `locale`, `product`, and `event`; Engine validates these names and limits each value to 128 characters. Hoja stores them separately from answers on each response, shows them in response detail, and includes columns in CSV exports. Owners can enable URL prefill per short-answer or single-choice question with `prefill_<field>=value`; choice prefills must match a declared option. Email, phone, and long-answer questions cannot be prefilled. Keep personal information out of URL values because URLs may be copied or logged.

The Event RSVP starter uses this same flow: choose the template, edit event-specific details, publish, then copy the public link from Share. It collects attendance, guest count, contact email, and optional dietary or accessibility requests.

The Engine submission record type contains one public allowlisted JSON field, `answers_json`; this keeps response schema stable as an owner edits questions. Client sends declared answers and URL context inside that field. Engine silently acknowledges non-empty honeypot values without persisting them and rate-limits public submissions by tenant and client IP. The honeypot and rate limit reduce basic automated abuse; they do not replace CAPTCHA or respondent verification for high-risk forms. Engine remains the authority for access, validation, throttling, and persistence.

## Verification boundary

The browser E2E uses a controlled Engine contract fixture to exercise the owner-to-respondent journey without changing a tenant. Engine tests cover public question binding, allowlist projection, and funnel storage/API behavior. A live disposable-tenant run is still needed to verify session cookies, activation, and owner response permissions together.
