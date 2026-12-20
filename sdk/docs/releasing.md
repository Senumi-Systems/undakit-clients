# Releasing the TypeScript SDK

The package is `@undakit/extension-sdk`. Releases are initiated from the monorepo root with a tag like `sdk-typescript/v0.3.0`. The root `sdk-publish.yml` workflow checks the package version, builds and verifies the npm archive, then publishes it with npm trusted publishing.

## One-time setup

Before the first release, an npm organization owner must:

1. Confirm the intended owner controls the `@undakit` npm scope and the release maintainer has publish permission and two-factor authentication.
2. Publish the reviewed first version from an authorized npm session if npm requires the package to exist before configuring its trusted publisher.
3. Configure npm trusted publishing for `Senumi-Systems/undakit-clients`, workflow `sdk-publish.yml`, and GitHub environment `npm-publish`.
4. Configure the GitHub environment reviewer and tag protection for `sdk-typescript/v*` according to the release owners' policy.
5. Confirm a successful trusted publication and provenance before announcing the package.

Do not put an npm write token in repository secrets. If trusted publishing cannot be configured, have the npm organization owner choose and document an alternative before release.

## Each release

1. Update `version` in `package.json` and add user-facing changes to `CHANGELOG.md`.
2. From `sdk`, run `bun install --frozen-lockfile`, `npm run prepublishOnly`, `npm run check:contracts`, `npm run check:example`, and `npm pack --dry-run --json`.
3. Review the package archive and its SHA-256.
4. Create the root-repository tag `sdk-typescript/v<version>`. The workflow verifies the packed files and waits for the configured `npm-publish` environment approval.
5. Verify the published version, package contents, registry integrity, and provenance before announcing the release.

The workflow does not create the npm scope or configure GitHub environment and tag-protection settings.
