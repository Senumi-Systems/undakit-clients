# Workspace contract architecture

Date: 2026-10-16
Status: request inbox and details are implemented against the generated Engine v2 contract. Compatibility release and manual UAT gates remain open.

The Engine [target-state specification](https://github.com/Senumi-Systems/undakit-engine/blob/main/docs/architecture/target-state-spec.md) describes planned public types and endpoints. Treat it as a planning document; the Engine implementation and capability registry define what is currently supported.

## Ownership

This standalone React client renders authorized server state and invokes business operations. Engine owns authorization, request eligibility, approval decisions, workflow execution and durable history. Cloud owns deployment/commercial management and is optional for the workspace.

## G8 implementation

| File | Change |
|---|---|
| `src/types/api.ts` | Replace duplicated fixed transport DTOs with generated imports; retain local presentation models |
| `src/lib/api/client.ts` | Use generated runtime decoders and error types; preserve credentials, CSRF and cancellation |
| `src/lib/api/requests.ts` | Typed list/get/submit/respond/reassign/cancel/history/read operations |
| `src/generated/engine-v2.ts`, `src/generated/engine-v2.manifest.ts` | Digest-pinned snapshot from clean Engine contract commit `f939ad94d409d3f74d21a07246485abd2d9027f2`; byte-identical to the SDK artifact. The npm release remains gated. |
| `src/routes/workspace/requests/`, `src/router.tsx` | Capability-gated task inbox and detail route with server-provided actions, assignment history, response retry/stale recovery |
| `src/routes/workspace/onboarding.tsx` | When the optional Cloud onboarding assistant is unavailable, offer a direct route into the Engine-backed request inbox |
| `src/lib/realtime.ts`, `src/components/layout/RootLayout.tsx`, `src/lib/workspace-cache.ts` | Request invalidation/refetch, reconnect cleanup, tenant/actor-scoped caches and notification storage; scope cleanup evicts inactive stale projections without cancelling active page queries |

The current Engine local stream projects inbox notifications as the generic `change` envelope with `operation: "notification"` and recipient-authorized opaque `payload.request_id`/`event_id`. The UI treats that envelope only as a signal to invalidate request queries; it does not copy those IDs or other payload fields into a toast. It also accepts the versioned `undakit.request.*` event names defined by the target contract. The durable event-name migration remains an Engine contract/release gate.

AI approval grants in `src/lib/api/approvals.ts` remain separate from business requests. Document state machines in `src/lib/api/system.ts` and the admin workflow editor remain separate from durable orchestration. Do not rename either to disguise incompatible semantics.

## Client rules

- Generate fixed models, enum values, branded IDs and decoders from one Engine contract release.
- Keep revision values as strings in new v2 contracts. Preserve v1 wire representation until its removal release.
- Request detail supplies assignment IDs and assignment-specific allowed responses. The server still rechecks authority on every response.
- Retain a stable idempotency key for a retried action and send expected revision. Actor identity is never authoritative browser input.
- Subject edits require refreshed evidence and a new decision. Display typed stale/conflict outcomes.
- Approval and fulfillment are separate; show continuation operation state after a decision.
- Realtime is not a source of unrestricted record snapshots. Scope query keys by tenant/actor and clear them on tenant switch.
- New features are capability-gated. Initial approvals are online; no automatic offline decision replay.

## Distribution and tests

Preserve the existing same-origin deployment: static workspace, `/api` to Engine, optional `/api/cloud`, tenant `/s/:site` paths and realtime forwarding. Browser configuration contains no service secrets. Embedded `undakit/ui` consumes the same contracts until a separate distribution-parity decision replaces it.

Verification on 2026-10-16: `bun run check:contracts`, `bun run test` (51 files, 212 tests), and `bun run build` passed. The repository-wide `bun run lint` fails on hundreds of existing legacy errors; lint on the changed request routes, detail/inbox render tests, API wrapper, storage code, RootLayout, onboarding fallback, and workspace-cache utility/regression test passed. The follow-up realtime implementation lint passed; lint on `src/lib/realtime.test.ts` reports 68 pre-existing `any`/`this` violations. Unit coverage includes contract decoding, same-origin/CSRF request transport, versioned and current local-notification request invalidation, workspace query cleanup, tenant-scoped notification storage, server-authorized response rendering, stale-state rendering, capability fallback, and accessible inbox controls. A built-preview browser accessibility snapshot confirmed the inbox control group and focusable toggle buttons; a subsequent real Chrome Tab sequence reached Needs action, Sent, Waiting and Completed in order. A disposable MySQL-backed live check at 390×844 rendered an assigned task card with status, sender metadata and open action, with no horizontal overflow. A production-preview cold-load query race was traced to tenant/actor-scope cleanup removing an active request query. Cleanup now evicts inactive stale projections while preserving active queries; a deferred-query regression test proves the in-flight result reaches its observer. After rebuilding, four direct cold navigations through the production preview with the local mock API rendered the assigned task on first load. An authenticated UAT against a new tenant in the auto-removed tmpfs MySQL container created a second user, assigned a direct task, and confirmed the assignee saw it on four direct cold navigations; all request-list GETs returned 200 and Chrome reported no console errors. In a no-Cloud production-preview UAT, the initial onboarding conversation request returned the expected Cloud 502, showed the new optional-assistant fallback, and its Open requests action loaded the Engine inbox successfully. The request flow used no Cloud service or broker. In isolated live UAT, a disposable Engine/MySQL tenant completed admin login, second-user creation, task assignment, assignee login, request detail, response, resolved history, and delivery of an authorized request event across admin and assignee browser sessions. The assignee inbox refetched and displayed the new task without switching views. A clean archive build of Engine tag `v1.0.0-alpha`, paired with its own fresh MySQL schema, also completed authenticated Studio login; its legacy navigation omitted optional capabilities and the inbox showed the disabled-capability state without calling request APIs. An earlier `+dirty` tag binary check was discarded because it included working-tree request capability code. The preview proxy was corrected after UAT exposed a host/cookie mismatch. A clean old Engine binary also passed live SDK capability discovery (`supported: []`) and the legacy `listDoctypes()` call (four results) using the authenticated session. Authenticated Studio/SDK overlap is locally verified; coordinated contract/SDK release remains open.
