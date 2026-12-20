# Undakit Workspace UI

React 19 standalone frontend for the Undakit customer workspace, powered by the Undakit config-driven application engine. Product branding uses Undakit; engine APIs and technical references retain Undakit.
Workspace views are data-driven and the UI includes a page-manifest runtime
for generated screens. The same build supports host-based and path-based tenant
URLs.

## Architecture and contract migration

The [architecture contract plan](docs/architecture-contracts.md) defines the target ownership, public interfaces, consumer migration and release gates. It is planned work; current behavior is determined by the implementation and supported capabilities.

## Tech Stack

| Layer | Technology |
|-------|-----------|
| Framework | React 19 |
| Router | TanStack Router (code-based routes) |
| Data Fetching | TanStack Query |
| Tables | TanStack Table |
| Forms | Schema-driven React components with shared field renderers and runtime validation |
| Components | Undakit UI primitives built on Base UI and Tailwind CSS |
| Styling | Tailwind CSS v4 |
| State | Zustand |
| Build | Vite + bun |

## Project Structure

```
src/
├── router.tsx              # Route tree and root 404 handling
├── routes/
│   └── workspace/
│       ├── auth/login.tsx  # Login page
│       ├── index.tsx       # Home dashboard
│       ├── $doctype/       # Dynamic CRUD routes
│       │   ├── index.tsx   # List view
│       │   ├── new.tsx     # Create form
│       │   └── $name.tsx   # View/Edit form
│       └── admin/
│           ├── doctypes.tsx     # DocType visual builder
│           ├── permissions.tsx  # Role × DocType matrix
│           ├── workflows.tsx    # State machine editor
│           ├── versions.tsx     # Config version history
│           ├── users.tsx        # User CRUD + password reset
│           └── secrets.tsx      # AI provider key management
├── components/
│   ├── layout/             # Sidebar, AuthGuard, RootLayout
│   ├── forms/              # Config-driven form widgets per field type
│   ├── tables/             # DataTable (desktop + mobile stacked cards)
│   ├── chat/               # AI ChatWidget + useChat hook
│   ├── ui/                 # Shared UI primitives
│   └── views/              # Workspace and manifest-rendered view components
├── lib/
│   ├── api/                # API client + typed functions
│   │   ├── client.ts       # Base fetch wrapper (CSRF, envelope)
│   │   ├── resources.ts    # CRUD for doctype resources
│   │   └── system.ts       # Admin endpoints (users, secrets, roles, etc.)
│   ├── auth-store.ts       # Zustand auth store
│   ├── ui-store.ts         # Zustand UI state (sidebar, theme)
│   ├── basepath.ts         # Multi-site path helpers
│   ├── computed-fields.ts  # Client-side computed field evaluation
│   └── expression-eval.ts  # SUM(), ROUND(), arithmetic parser
└── types/                  # Shared API and domain types
```

## Development

```bash
bun install --frozen-lockfile
bun run dev          # Dev server (hot reload, proxies /api -> :8000)
bun run build --mode production
bun run test
```

See [DEPLOYMENT.md](DEPLOYMENT.md) for runtime configuration, SPA rewrites,
404 handling, compression, and multiple frontend instances.

### Dev Server

The dev server proxies `/api` and `/console` requests to `http://localhost:8000`. Start the Go backend separately:

```bash
# Terminal 1: Backend
make serve

# Terminal 2: Frontend
bun run dev
```

The dev server runs on port 5173 by default. Login at the workspace running on port 8000, then switch to port 5173 for hot-reload development.

Dev-server environment variables (read by `vite.config.ts`):

| Variable | Default | Purpose |
|---|---|---|
| `VITE_ENGINE_URL` | `http://localhost:8000` | Engine that `/s/<tenant>/api` and `/api` are proxied to |
| `VITE_CLOUD_URL` | `http://localhost:8081` | Cloud that `/api/cloud` and `/api/public/catalog` are proxied to |
| `UNDAKIT_DEV_CLOUD_ORIGINS` | unset | Extra browser origins allowed (credentialed CORS) by `bun run dev` and `bun run preview`, comma-separated |

The Cloud portal's handoff exchange (`POST /s/<tenant>/api/auth/cloud/handoff`)
is a credentialed cross-origin request, so the dev server only answers it for
known Cloud origins: `http://localhost:5174`, `http://127.0.0.1:5174`,
`http://localhost:5176` and `http://127.0.0.1:5176`. If your local Cloud runs on
another port, add its origin instead of editing the config:

```bash
UNDAKIT_DEV_CLOUD_ORIGINS=http://localhost:18081,http://127.0.0.1:18081 bun run dev
```

Entries are added to the defaults. Only exact `http(s)` origins are accepted;
`*`, paths, other schemes and unparsable entries are ignored.

### Production Build

```bash
bun run build --mode production
# Output: dist/
```

## Key Patterns

### Config-Driven Rendering

Dynamic forms read the doctype schema from `GET /api/v1/system/doctype/:name` through the shared API client and render fields generically:

- **Form fields**: Each `fieldtype` maps to a widget component (Data→Input, Select→Dropdown, Link→Autocomplete, Table→ChildTableEditor, etc.)
- **List columns**: `in_list_view: true` fields become table columns. Field type determines cell renderer.
- **Workflow bar**: Current state badge (color from workflow config), action buttons filtered by role+state
- **Constraints**: field constraints are evaluated by shared form-runtime helpers

### Multi-Site Routing

The SPA auto-detects the basepath (`/s/:site` prefix). The shared `sitePath()` and API client preserve this prefix for API requests; TanStack Router defines the workspace route tree in `src/router.tsx`.

### Mobile Responsive

- Sidebar collapses to hamburger menu
- Tables become stacked card layout (`hidden md:` / `md:hidden`)
- Permissions uses role drill-down accordion
- Workflow editor uses collapsible card sections

### Auth

- **Workspace auth**: SiteGuard validates `undakit_sid` cookie → user + roles from `_undakit_user`
- **Console auth**: Separate system (SystemGuard) with `undakit_console_sid` cookie
- **CSRF**: Double-submit cookie pattern, `X-Undakit-CSRF-Token` header
- **AuthGuard.tsx**: Wraps entire app, skips public paths (login, console)

### AI Chat Widget

Floating Intercom-style panel (bottom-right), embedded in `RootLayout.tsx`. Restores the context-scoped transcript with `GET /api/v1/ai/chat` and sends new turns to `POST /api/v1/ai/chat` through the shared API client. The backend tracks each turn as an AI run and uses the current doctype registry for tool execution. The legacy `/api/chat` and `/api/v1/chat` routes are retired.
