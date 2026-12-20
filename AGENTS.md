# Repository guidance

This repository contains three clients: the React workspace in `web`, the Kotlin Android app in `mobile`, and the TypeScript extension/client SDK in `sdk`.

## Boundaries

- `undakit-engine` owns API contracts, tenant identity, authorization, business rules, and workflow execution. Clients consume Engine APIs and must not duplicate server-side security decisions.
- Keep web, Android, and SDK dependencies and releases independent. Share a client helper only when at least two components have a real common implementation; do not create a generic `common` package for convenience.
- Generated contract artifacts are sourced from the Engine repository. Preserve the pinned source revision and regenerate through each component's documented contract check.
- Do not put secrets, tenant credentials, signing keys, or production URLs in source or sample configuration.
- Keep product branding and bundled assets under Undakit. Tenant branding is data supplied at runtime and must continue to work.

## Checks

- Workspace: from `web`, run `bun run typecheck`, `bun run lint:ci`, `bun run test`, and `bun run build` for code changes.
- Android: from `mobile`, use JDK 17 and run `./gradlew :app:lintDebug :app:testDebugUnitTest :app:assembleDebug :app:assembleRelease` for code changes.
- TypeScript SDK: from `sdk`, run `bun run check:contracts`, `bun test`, `bun run build`, `bun run lint`, and `bun run check:example` for code changes.
- For branding-only changes, run a case-insensitive scan for retired product names and inspect all changed identity assets.

Check `git status` before editing. Preserve existing local changes and do not rewrite a user's branches or history.
