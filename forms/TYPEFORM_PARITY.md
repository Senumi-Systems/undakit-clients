# Hoja and Typeform capability map

This inventory uses Typeform's published Help Center and developer documentation as a representative baseline. It does not assume that every Typeform feature should be copied unchanged: hosted payments, AI, integrations, and media capture need product, cost, privacy, and security decisions of their own.

## Current Hoja baseline

- Question types: short text, long text, email, phone, single choice, multiple choice, rating, and NPS.
- Form workflow: create from feedback, onboarding, developer feedback, and RSVP templates; edit; preview; publish; copy a public link; collect and review responses.
- Analytics: opened, started, submitted, and completion counts; response CSV export.
- Abuse controls: Engine-side input validation and submit throttling, public honeypot, and request size limits.

## Capability inventory

| Area | Typeform documents | Hoja status | Suggested Hoja sequence |
|---|---|---|---|
| Basic questions | Short/long text, email, phone, number, date, website, address, choices, dropdown, yes/no, checkbox, legal consent | Partially supported: text, email, phone, choices | Core authoring: number/date/website, dropdown, consent, reusable contact block; add address after validation and privacy model |
| Ratings and structured answers | NPS, opinion scale, rating, ranking, matrix, slider | Rating and NPS supported | Core authoring: opinion scale and ranking; matrix and slider after accessible interaction patterns are specified |
| Content blocks | Welcome/statement and configurable end screens | Basic title/description and fixed thank-you state | Core authoring: welcome, statement, and configurable completion screen |
| Media and specialist inputs | Picture choice, file upload, audio/video, signature, scheduler, payment, Google Drive upload | Not supported | Separate integrations phase; each needs provider, retention, consent, and security design |
| Validation | Built-in format checks, date bounds, regex rules, character limits | Email and phone syntax/plan validation; existing text size/choice checks | Core authoring: per-question length, numeric/date bounds, safe regex validation, custom respondent-facing errors |
| Workflow logic | Branching, hide questions/choices, calculations, scores, outcomes, segmentation, variables | One-rule show/hide based on an earlier single-choice, rating, or NPS answer; feedback and product survey templates demonstrate branching | Core workflow: multi-branch jumps and answer-choice visibility, then calculations and quiz scores/outcomes |
| URL data | Pre-fill respondent data and collect campaign/source parameters | Allowlisted UTM/source/locale/product/event context is attached to responses; owners can opt short-answer and single-choice questions into URL prefill; personal fields are excluded | Next: aggregate campaign/source reporting, then signed-token handoff for cases that need person-level linking |
| Partial responses | Save at configured checkpoints; later complete/merge; response-type filters | Not supported; only opened/started analytics are collected | Insights phase: first add privacy-safe drop-off aggregates; add partial response storage only with consent, retention, and resume behavior |
| Results and analytics | Response tables, filters/search, summaries, exports, shared reports | Inbox/detail, aggregate funnel, CSV export | Insights phase: filters/search and per-question summaries; private shareable reports later |
| Question-by-question insights | Views/drop-off per question and historic trends | Form-level opened/started/submitted only | Insights phase: page-level view/drop-off events without answer values; clearly label estimates and retention |
| Spam and duplicates | Invisible spam scoring, quarantine/recovery, duplicate controls | Honeypot and process-local request throttling | Security phase: configurable duplicate policy, spam review queue, recoverable false positives, shared/distributed throttling |
| Design and brand | Themes, colors/fonts/background/logo, brand kits, system copy | Hoja workspace styling, basic title and description | Design phase: per-form theme fields, reusable workspace brand kit, configurable system messages |
| Languages and accessibility | Localized system messages, translations, browser-language selection, manual language link | English UI, responsive public forms, keyboard reorder controls | Core: localized validation/system text and per-form translations, with translated content kept reviewable by the owner |
| Distribution | Public link, QR, standard/full-page/popup/slider/popover/side-tab embeds, custom URL/domain, email/social share | Public link and copy action | Distribution phase: QR and standard/full-page embed; custom domains and other embed modes after deploy/runtime support |
| Automation and integration | Email follow-up, webhooks, spreadsheet/CRM/chat/automation integrations | No form-level outbound integrations | Integration phase: signed webhooks first, then Engine/Cloud-native email and selected connectors with delivery logs and retries |
| Contacts and lead qualification | Contact records, response enrichment, AI lead questions/scoring/routing, follow-up automation | No contact sync, enrichment, or lead scoring | Growth workflows: start with Engine-native contact mapping and explicit owner-defined scoring; enrichment requires a reviewed provider and consent policy |
| Team collaboration | Workspaces, members, owner/editor/viewer roles, response permissions | Engine workspace authorization; no Hoja form-specific collaboration controls | Team phase: make form permissions and response access visible and auditable in Hoja |
| Lifecycle and discoverability | Close manually, scheduled close date, response cap, SEO metadata/indexing | Publish and stable route; no schedules, caps, or SEO settings | Core operations: close/pause, deadline and response cap enforced by Engine; add metadata only where public hosting supports it |
| AI assistance | Form drafting, lead qualification, answer clarification, FAQ from a knowledge base | Not supported | Optional phase after privacy, model cost, tenant controls, and respondent disclosure are agreed |

## Delivery gates

1. **Core parity:** accessible question settings, remaining common input types, safe validation, welcome/end screens, multi-step branching, URL parameters, duplicate forms, and a real response journey through Engine.
2. **Owner insight:** response search/filter, summaries, privacy-safe drop-off analytics, and a recoverable spam queue. Partial answers require explicit retention and respondent-resume rules before implementation.
3. **Distribution and brand:** configurable themes, QR generation, embed code, and custom domain support with production routing and CSP checks.
4. **Connected workflows:** signed webhook delivery, notifications, and selected integrations with tenant-scoped secrets, retries, audit history, and SSRF protection.
5. **External capabilities:** file/media storage, calendar scheduling, signatures, and payments through dedicated providers. Never collect payment card data in Engine form answers.
6. **AI capabilities:** draft generation, answer clarification, and grounded FAQ only after data-use controls, costs, and opt-in behavior are defined.

Each gate should have one browser-tested owner-to-respondent flow. Add the next capability only when the prior gate is stable against the Engine contract.

## Typeform references

- [Question types](https://help.typeform.com/hc/en-us/articles/360051789692-Question-types)
- [Workflows: logic, calculations, variables, and URL data](https://help.typeform.com/hc/en-us/articles/33526973403924-Create-Workflows-for-your-form)
- [Answer validation](https://help.typeform.com/hc/en-us/articles/47605590883476-Answer-validation)
- [Partial responses](https://help.typeform.com/hc/en-us/articles/21102221958676-Collect-partial-responses)
- [Spam prevention and recovery](https://help.typeform.com/hc/en-us/articles/35948010629396-Spam-prevention)
- [Sharing, QR, and embeds](https://help.typeform.com/hc/en-us/articles/360029252892-Share-your-form), [embed types](https://help.typeform.com/hc/en-us/articles/360029249212-Embed-your-form)
- [Themes](https://help.typeform.com/hc/en-us/articles/4404774861588-Use-themes-to-give-your-form-a-great-design)
- [Webhooks](https://help.typeform.com/hc/en-us/articles/360029573471-Webhooks)
- [Response limits and scheduled closing](https://help.typeform.com/hc/en-us/articles/360050913591-Close-your-form)
- [Question-by-question views and drop-off](https://help.typeform.com/hc/en-us/articles/360050449632-Understand-your-question-by-question-insights)
- [Form language and multi-language forms](https://help.typeform.com/hc/en-us/articles/360050914231-Change-your-form-language), [translations](https://help.typeform.com/hc/en-us/articles/23541138531732-Create-multi-language-forms)
- [Workspace roles](https://help.typeform.com/hc/en-us/articles/9500648519316-Workspace-roles-explained)
- [AI lead qualification](https://help.typeform.com/hc/en-us/articles/16740552859796-Use-AI-to-score-and-qualify-leads), [response enrichment](https://help.typeform.com/hc/en-us/articles/23794452273812-Response-enrichment-with-Typeform)
