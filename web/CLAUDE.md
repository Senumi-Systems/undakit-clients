# Workspace web development notes

These notes apply only to `web`; the repository-wide boundaries and commands are in [`../AGENTS.md`](../AGENTS.md).

- Use the shared API client in `src/lib/api/client.ts` so path-based tenant routing and CSRF behavior remain consistent. Do not build tenant API URLs by hand.
- Format money from field/site metadata through `resolvePrecision` in `src/lib/site-settings.ts`; do not hard-code currency precision.
- Keep the lint ratchet stable. Avoid new `any`, hook lint violations, and state updates in effects.
- For UI changes, inspect desktop and phone layouts and report the visual check.
- Do not hand-edit generated Engine contract files. Run the component contract check against the pinned Engine source.
