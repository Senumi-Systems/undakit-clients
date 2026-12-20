# Contributing

This monorepo keeps the web workspace, Android client, and TypeScript SDK together while preserving their independent build systems.

## Work in a component

- Web workspace: `web/README.md` and `web/CLAUDE.md`.
- Android app: `mobile/README.md` and `mobile/CONTRIBUTING.md`.
- TypeScript SDK: `sdk/README.md`.

Install and run commands from the component directory so its lockfile and toolchain are used. Root CI runs component checks from those same directories.

## Engine contracts

The Engine at [Senumi-Systems/undakit-engine](https://github.com/Senumi-Systems/undakit-engine) is the contract producer. UI, Android, and SDK changes that consume generated contracts must keep their manifest revision and artifacts in sync. Use each component's contract-check command before changing a generated file.

## Pull requests

Keep changes focused on one component or a necessary cross-client contract change. Describe the user-visible behavior, the components affected, and the checks run. Avoid committing local build outputs, private endpoints, credentials, signing files, or generated screenshots that still show retired branding.
