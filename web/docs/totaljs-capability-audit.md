# Total.js capability review

Reviewed: 2026-12-21. Scope: capabilities shown in the Total.js stack image and the follow-up requests for document templates, reporting, email setup, and PDF exports. This records implementation evidence and remaining product gaps; it is not a claim that Undakit matches the whole Total.js stack.

## Capability map

| Area | Evidence in checked-in code | Finding |
| --- | --- | --- |
| Tables and authoring | `web/src/routes/workspace/admin/doctypes/editor.tsx`, `web/src/components/views/registry.tsx`, `web/src/manifest/runtime/ManifestRenderer.tsx`, and adjacent tests | DocTypes, page manifests, forms, list views, filters, saved views, and table actions already exist. Standard DocType lists now export their filtered result set to PDF. Published-query lists have their own export in `web/src/components/views/published/PublishedRecords.tsx`. Both cap exports at 2,000 rows. |
| Workflows | `web/src/routes/workspace/admin/automations.tsx`; Engine `internal/workflow/` and `internal/engine/workflow_*_integration_test.go` | The UI authors, checks, previews, and saves workflow drafts; Engine runs durable workflows. Email delivery still depends on Engine SMTP configuration. |
| Reports and dashboards | `web/src/components/explore/ExplorePage.tsx`, `ExploreResult.tsx`, `web/src/components/insights/InsightsPage.tsx`, `web/src/components/insights/dashboard-export.ts`; Engine `internal/api/explore_reports*.go` | Explore supports saved reports, ranges, comparisons, filters, charts and tables. Report PDFs include a chart when the selected view is bar or line and include the result table and filters. Dashboard PDF uses the browser print dialog; dashboard CSV combines tile and chart values. No separate reporting runtime is needed. |
| Document templates | `web/src/routes/workspace/admin/print-formats.tsx`, `web/src/components/ui/docx-template-editor.tsx`, `web/src/components/views/PrintAction.tsx`, `PrintPreview.tsx`; Engine `internal/print/` and `internal/api/print_endpoint.go` | The template designer edits document structure and HTML, shows a sandboxed sample, and saves into versioned Engine configuration. Engine renders authorized record data to PDF and DOCX. A formal A4 Internal Request template was activated and its PDF was inspected from the running Engine. |
| Attachments and files | `web/src/components/forms/AttachmentField.tsx`, `web/src/components/ui/upload.tsx`, `web/src/lib/api/files.ts` and their tests | Record attachments and uploads exist. This is not a general drive, file collaboration, or document-management suite. |
| Email and provider setup | `web/src/routes/workspace/admin/secrets.tsx`; Engine `internal/api/email_provider.go`, `internal/email/`, and `internal/engine/workflow_builtin_actions.go` | Workspace admins can see whether SMTP is configured and send a test email to their account. SMTP host and credentials remain operator-managed Engine configuration. The screen does not configure an email provider or let tenants store SMTP credentials. AI provider API keys are a separate secrets workflow. |
| SDK and mobile | `sdk/src/generated/engine-v2.ts`, `sdk/src/validation.ts`, `mobile/app/src/main/java/com/undakit/mobile/` | The SDK and mobile app consume Engine contracts and runtime APIs. The reviewed client repositories do not provide the web template designer or report-PDF authoring flow in native mobile. |
| Cloud fleet management | Cloud `internal/provisioning/`, `internal/controlplane/`, and deployment adapters | Cloud handles deployment and fleet workflows. Tenant reporting, SMTP secrets, and document rendering belong to Engine/client surfaces, not Cloud provisioning. |

## Changes completed in this slice

- Added a formal starter template for a selected DocType and made changing the DocType regenerate the starter fields for new templates.
- Kept the template in the versioned tenant configuration and rendered actual record data through the Engine’s authorized print API.
- Added report PDF output with filter metadata, chart (when applicable), tabular values, and total.
- Added filtered-list PDF output to standard DocType lists in addition to published-query lists. It fetches the complete filtered result set page by page, preserves search/filter/sort inputs, and stops at 2,000 rows with an actionable message.
- Reviewed the SMTP screen and the cross-stack boundary; no Cloud or mobile changes were needed for this slice.

## Verified behavior and limits

- Client typecheck and production build pass. Focused Vitest checks for the template designer, report model, and manifest renderer pass (75 tests).
- In the live local demo, the Engine returned an authorized PDF for `IR-0013`; extracted text included the record reference, assignee, status, date, and generated footer. The rendered page was visually inspected.
- In the live local demo, Explore produced a PDF preview with a chart and four table rows (three periods plus total). The screenshot was visually inspected.
- The standard DocType list displays an `Export filtered PDF` action. Its PDF data path uses the same manifest resource and interaction state as the visible list, then fetches additional pages before rendering. In the live demo, filtering by `IR-0013` exported exactly that one matching row; the generated table was visually inspected.
- The reviewed PDF renderer does not claim PDF/UA tagged-document conformance. Browser dashboard PDF also depends on the browser’s print dialog and the user choosing Save as PDF.
- The 2,000-row cap is intentional to bound browser memory and document size. For larger datasets, use report/export workflows or introduce an asynchronous server-side report job.
- Tenant-managed SMTP credential entry, schedules/email delivery for reports, and cross-client document-template editing remain unimplemented product capabilities. They were not introduced without a credential-reference contract or a specific approved workflow.

## Architecture decision

Extend the existing DocType, config-pack, Engine print, and reporting APIs. Keep authorization and record reads in the Engine, configuration versioned, Cloud fleet management separate, and client SDK/mobile as API consumers. No second runtime is justified by the reviewed requirements.
