# Hoja 100-seat event launch gate

This checklist defines what must pass before Hoja is offered to attendees as a standalone product. A development preview is not launch evidence.

## Customer journey

- [ ] A new Hoja customer can create a Cloud account and a dedicated Engine tenant without selecting or mutating an existing approvals tenant.
- [ ] Signup, retry, verification, and recovery work after a refresh. Product setup choices survive into the new tenant.
- [ ] Cloud provisions the Hoja baseline and routes a verified owner through a short-lived, single-use `hoja` handoff.
- [ ] The owner creates and publishes a form, submits anonymously from another browser, and sees the response and funnel counts in their own workspace.
- [ ] A second tenant cannot read, export, or alter the first tenant's forms, responses, or analytics.

## Event operations

- [ ] Run a load rehearsal with 100 attendee accounts and realistic simultaneous form opens/submissions. Measure signup/provisioning completion, response latency, error rates, and recovery time.
- [ ] Confirm Cloud signup and package-selection rate limits do not reject legitimate attendees sharing the venue network; keep abuse controls enabled and document the event-specific setting.
- [ ] Confirm the event's public URL, TLS, email delivery, support contact, backups, monitoring, and rollback owner.
- [ ] Publish a clear pilot offer and limits: workspace seats, responses, retention, and what happens when a limit is reached.
- [ ] Publish privacy, deletion, retention, terms, and support copy that matches deployed behavior.

## Current blockers

Items below remain release blockers until verified against the deployed Cloud and Engine configuration:

- Cloud stores the Hoja product ID and onboarding choices on the durable provisioning job and lead notes, but the new Engine tenant does not yet load them into a user-visible Hoja profile or apply the chosen starter form.
- Signup has a required acknowledgment checkbox, but no approved Hoja terms/privacy URLs or server-persisted terms version are configured yet.
- The deployed Cloud environment must set `UNDAKIT_CLOUD_HOJA_SIGNUP_VERIFY_BASE_URL` to Hoja's same-origin app URL.
- Cloud and Engine now support product-bound Hoja handoff; production hosting must preserve tenant routing and the Engine session cookie through the same-origin proxy.
- Hoja login currently resolves a customer's default Cloud workspace. An account that already belongs to a different product workspace cannot yet add/select a separate Hoja workspace; the first event cohort must use new Cloud accounts or this membership flow must be extended.
- Cloud limits Hoja baseline signup by IP to 10 per hour. A venue-wide NAT can block a 100-person event; rehearse and configure an event-safe abuse-control policy before launch.
- Public submission and funnel endpoints need a deployed abuse-control/rate-limit policy that can handle a shared venue NAT while limiting automated spam.
- New responses use Engine's shared tenant store and server-side question validation. Legacy answers in existing per-form DocTypes have not been migrated into the shared inbox/export.
- A fixture-based browser test does not prove a fresh Cloud-to-Engine tenant journey or 100-seat capacity.

## Go/no-go evidence

Record the deployed release IDs, exact app and Cloud origins, Engine version, test run links, measured 100-user results, rollback procedure, and on-call owner here before announcing the event launch.
