# Undakit Clients

One repository for the Undakit web workspace, Android app, and TypeScript client SDK. The Engine remains in [undakit-engine](https://github.com/Senumi-Systems/undakit-engine) and owns authentication, authorization, tenant data, workflows, and the public API contract.

## Repository layout

```text
web/       React workspace and authoring UI
forms/     standalone public forms authoring and respondent client
mobile/    Kotlin and Jetpack Compose client
sdk/       TypeScript SDK for Engine extensions and clients
```

Each component keeps its own toolchain and release cadence. The root CI runs the appropriate checks for each component; the Android app uses Gradle, while the web workspace and SDK use Bun.

## Local development

### Web workspace

```bash
cd web
bun install --frozen-lockfile
bun run dev
```

### Android app

Use JDK 17 and Android SDK platform 35:

```bash
cd mobile
./gradlew :app:assembleDebug
```

### TypeScript SDK

```bash
cd sdk
bun install --frozen-lockfile
bun run build
bun test
```

### Forms client

```bash
cd forms
bun install
bun run dev
```

The forms client uses the active tenant Engine session for authoring and serves public respondent links without requiring a respondent account. See [forms/README.md](forms/README.md) for the Engine routes and data model.

For the full check commands and contract-sync instructions, see [Contributing](CONTRIBUTING.md).

## API contract ownership

The Engine repository is the source of truth for API and workflow contracts. Generated client artifacts in this repository carry a pinned Engine revision and are checked against that revision in CI. Do not hand-edit generated contract files; update them from the Engine producer and review the consumer changes together.

## Brand assets

The workspace and Android app use the Undakit modular tile mark. Tenant-provided branding remains tenant-controlled and is not replaced by the product logo.
