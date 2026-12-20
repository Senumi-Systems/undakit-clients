# Undakit product UI guidelines

These guidelines apply to onboarding and the workspace UI. They aim for a calm, approachable product where the next action is obvious.

## Hierarchy

- Give each screen one primary question or decision.
- Use one page title, one short explanation, then the control. Avoid repeating the same question as both heading and label.
- Reserve strong weight and the brand color for the active step, selected choice, or primary action. Use muted text for supporting detail.
- Keep optional or advanced choices visually quieter than the main path.

## Forms

- Ask only for information needed to make the next useful decision. Collect team membership when inviting people, not while creating the first workspace.
- Keep labels short and concrete. Put examples in placeholders or a single helper line, not both unless each adds distinct value.
- Use consistent control height, radius, padding, and focus treatment. Keep field groups separated by clear vertical space.
- Explain why a question matters when it is not self-evident. Let users skip information that is not required.

## Layout and content

- Use a readable content width (about 480–560px for setup forms).
- Separate page heading, form content, and footer actions into clear regions with generous spacing.
- Align table headers, values, and status indicators to shared column tracks. Prevent badges and labels from wrapping unexpectedly.
- Prefer realistic examples and concise copy over decorative cards or repeated helper text.

## Interaction and motion

- Make interactive controls respond immediately. Use short transitions for hover and focus, and visible pressed states for buttons.
- Use motion only to explain state or provide orientation. Keep it brief and honor `prefers-reduced-motion`.
- Keep keyboard focus visible and preserve native form semantics and autocomplete.

## Product workflow review and evidence

Start from the work people already do, before drawing new screens:

1. Collect a small, privacy-safe set of real spreadsheets, forms, messages, and
   output reports for one personal workflow and one small-business workflow.
2. Observe people doing representative jobs. Record the trigger, steps, records
   touched, decisions, exceptions, handoffs, mistakes, and what “done” means.
   Ask people to show their current work; do not ask them to invent a feature list.
3. Write a one-page job map and a data model: records, fields, relationships,
   states, permissions, volumes, and the source of truth for each value.
4. Make the native table/grid the default for repeatable row entry and review.
   Add a generated screen only when it makes a distinct frequent job easier,
   such as checkout, approval, guided intake, a mobile field task, or a decision
   summary with actions. A second route that only repeats the same rows is not
   a new workflow.
5. Prototype the riskiest task with realistic, messy data. Test it with people
   who did not design or implement it. Watch for errors, hesitation, backtracking,
   help requests, and whether they understand what a change will affect.
6. Implement, then repeat the same tasks in the real product at desktop and
   mobile widths. Check keyboard use, accessibility, loading and failure states,
   and the activity/change history. Do not call a flow successful because the
   page renders or the test suite is green.

### Change and conflict behavior

- Keep one record source with views that can have their own filters, sorting,
  grouping, visible columns, and order. A view change must not silently mutate
  records or another view.
- Preview schema changes in plain language. Show what is added, changed, or
  removed; which tables, views, and permissions are affected; and a before/after
  example. Make reversible presentation changes easy to undo. Make destructive
  data changes explicit and recoverable.
- For collaborative edits, make the current editor/change visible, preserve who
  changed what and when, show old and new values, and offer a clear recovery
  path. Do not silently overwrite a competing edit.
- Ask for confirmation only when the decision has a meaningful consequence.
  Phrase the buttons as the action (“Remove Room”, “Keep Room”), not as a vague
  “Yes/No”, and ensure the action can actually complete after confirmation.

### Independent success checks

Use the same task script and sanitized data in Undakit and a spreadsheet/database
baseline. Include first-time users from both target groups, not only product
staff. For each task record completion without coaching, time to a correct
result, wrong edits, recovery attempts, and requests for help. Small moderated
rounds are for finding problems, not for claiming statistical proof. Re-test
after fixes and have an independent reviewer audit permissions, destructive
changes, keyboard access, mobile layout, and whether generated screens add a
distinct job. Ship only when users can explain the outcome and safely recover
from a mistake.

Useful references:

- Steve Krug, *Don't Make Me Think, Revisited* — [publisher/author page](https://sensible.com/dont-make-me-think/).
- Don Norman, *The Design of Everyday Things* — [Hachette / Basic Books](https://www.hachettebookgroup.com/titles/don-norman/the-design-of-everyday-things/9780465050659/).
- Louis Rosenfeld, Peter Morville, and Jorge Arango, *Information Architecture: For the Web and Beyond* — [O'Reilly](https://www.oreilly.com/library/view/information-architecture-4th/9781491913529/).
- Nielsen Norman Group, [10 usability heuristics](https://www.nngroup.com/articles/ten-usability-heuristics/) and [recognition rather than recall](https://www.nngroup.com/articles/recognition-and-recall/).
- Baserow, [grid view](https://baserow.io/user-docs/guide-to-grid-view), [view customization](https://baserow.io/user-docs/view-customization), and [row change history](https://baserow.io/user-docs/row-change-history).
- Microsoft Excel, [Show Changes](https://support.microsoft.com/en-us/excel/get-help-with-show-changes-in-excel) and [co-authoring](https://support.microsoft.com/en-us/excel/get-started/collaborate-on-excel-workbooks-at-the-same-time-with-co-authoring).
