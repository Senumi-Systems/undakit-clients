import { useEffect, Suspense, lazy } from 'react'
import { RouteError } from '@/components/layout/RouteError'
import { createRouter, lazyRouteComponent, createRoute, createRootRoute, Outlet, Navigate, redirect, useNavigate } from '@tanstack/react-router'
import { RootLayout } from '@/components/layout/RootLayout'
import { ConsoleLayout } from '@/components/layout/ConsoleLayout'
import { AuthGuard } from '@/components/layout/AuthGuard'
import { useConsoleAuthStore } from '@/lib/console-auth-store'
import { Loader2 } from 'lucide-react'
import { ArrowLeft, Compass, Home, Sparkles } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { TenantExperienceProvider } from '@/lib/tenant-experience'
import { exploreSearchParams } from '@/components/explore/explore-model'
import { RouteLoadingFallback } from '@/components/layout/RouteLoadingFallback'
import { WorkspaceHomeRoute, WorkspaceOnboardingRoute } from '@/routes/workspace/home-route'

// Eagerly loaded core routes — always needed, no lazy-load flicker.
import ListPage from '@/routes/workspace/$doctype/index'
import { parseRecordListSearch } from '@/components/views/record-panel-route'
import { NewRecordRedirect, RecordOpenRedirect } from '@/components/views/RecordRedirects'
import { SessionEndedDialog } from '@/components/layout/SessionEndedDialog'
import { PhoneZoom } from '@/components/layout/PhoneZoom'
import { queryClient } from '@/lib/query-client'
import { ensureRecordSchemas } from '@/lib/api/doctype-schema'

// Lazy-loaded admin + secondary routes.
const LoginPage = lazy(() => import('@/routes/workspace/auth/login'))
const SignupPage = lazy(() => import('@/routes/signup'))
const AdminDoctypesPage = lazy(() => import('@/routes/workspace/admin/doctypes'))
const AdminPrintFormatsPage = lazy(() => import('@/routes/workspace/admin/print-formats'))
const AdminDoctypeEditorPage = lazy(() => import('@/routes/workspace/admin/doctypes/editor'))
const AdminVersionsPage = lazy(() => import('@/routes/workspace/admin/versions'))
const AdminPermissionsPage = lazy(() => import('@/routes/workspace/admin/permissions'))
const AdminAutomationsPage = lazy(() => import('@/routes/workspace/admin/automations'))
const AdminUsersPage = lazy(() => import('@/routes/workspace/admin/users'))
const AdminSecretsPage = lazy(() => import('@/routes/workspace/admin/secrets'))
const AdminScriptsPage = lazy(() => import('@/routes/workspace/admin/scripts'))
const AdminExtensionsPage = lazy(() => import('@/routes/workspace/admin/extensions'))
const AdminMarketplacePage = lazy(() => import('@/routes/workspace/admin/marketplace'))
const AdminApprovalsPage = lazy(() => import('@/routes/workspace/admin/approvals'))
const AdminAssistantPage = lazy(() => import('@/routes/workspace/admin/assistant'))
const AdminPageManifestsPage = lazy(() => import('@/routes/workspace/admin/page-manifests'))
const AdminPageManifestEditorPage = lazy(() => import('@/routes/workspace/admin/page-manifests/editor'))
const SettingsPage = lazy(() => import('@/routes/workspace/settings'))
const AgentsPage = lazy(() => import('@/routes/workspace/agents'))
const RequestsInboxPage = lazy(() => import('@/routes/workspace/requests'))
const RequestDetailPage = lazy(() => import('@/routes/workspace/requests/$id'))
const ModuleOverviewPage = lazy(() => import('@/routes/workspace/module-overview'))
const StudioPage = lazy(() => import('@/routes/workspace/studio'))
const ConsoleLoginPage = lazy(() => import('@/routes/console/login'))
const ConsoleDashboard = lazy(() => import('@/routes/console/index'))

function NotFoundPage() {
  const navigate = useNavigate()

  return (
    <main className="flex min-h-svh items-center justify-center overflow-hidden bg-background px-6 py-12 text-foreground">
      <div className="relative w-full max-w-xl text-center">
        <div className="pointer-events-none absolute -inset-24 -z-0 bg-[radial-gradient(circle_at_center,color-mix(in_srgb,var(--primary)_12%,transparent),transparent_62%)]" />
        <div className="relative z-10 mx-auto mb-8 flex h-20 w-20 items-center justify-center rounded-3xl border bg-card shadow-sm">
          <Compass className="h-10 w-10 text-brand" aria-hidden="true" />
        </div>
        <p className="relative z-10 text-xs font-semibold uppercase tracking-[0.2em] text-muted-foreground">Undakit workspace</p>
        <h1 className="relative z-10 mt-3 text-4xl font-bold tracking-tight sm:text-5xl">This page took a wrong turn.</h1>
        <p className="relative z-10 mx-auto mt-4 max-w-md text-base leading-7 text-muted-foreground">
          The address is not part of this workspace. The good news: your records are exactly where you left them.
        </p>
        <div className="relative z-10 mt-8 flex flex-wrap justify-center gap-3">
          <Button type="button" onClick={() => navigate({ to: '/workspace' })}>
            <Home className="h-4 w-4" aria-hidden="true" />
            Go to workspace
          </Button>
          <Button variant="outline" type="button" onClick={() => window.history.back()}>
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            Go back
          </Button>
        </div>
        <p className="relative z-10 mt-10 inline-flex items-center gap-2 text-xs text-muted-foreground">
          <Sparkles className="h-3.5 w-3.5 text-brand" aria-hidden="true" />
          Undakit keeps your business tools working together.
        </p>
      </div>
    </main>
  )
}

// Root — just auth guard, no layout.
const rootRoute = createRootRoute({
  component: () => (
    <TenantExperienceProvider>
      <PhoneZoom />
      <AuthGuard>
        <SessionEndedDialog />
        <Suspense fallback={<RouteLoadingFallback />}>
          <Outlet />
        </Suspense>
      </AuthGuard>
    </TenantExperienceProvider>
  ),
  notFoundComponent: NotFoundPage,
})

// Login route at root level — no sidebar. Public.
const loginRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/workspace/auth/login',
  component: LoginPage,
})

const signupRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/signup',
  component: SignupPage,
})


// Workspace layout with sidebar — all authenticated pages are nested here.
const workspaceLayout = createRoute({
  getParentRoute: () => rootRoute,
  path: '/workspace',
  component: () => <RootLayout />,
})

// Dashboard at /workspace.
const dashboardRoute = createRoute({
  getParentRoute: () => workspaceLayout,
  path: '/',
  component: WorkspaceHomeRoute,
})

const workspaceOnboardingRoute = createRoute({
  getParentRoute: () => workspaceLayout,
  path: 'onboarding',
  component: WorkspaceOnboardingRoute,
})

// The AI free-text workspace setup screen was retired (module choice happens at
// onboarding). Keep bookmarked and old-link /workspace/setup URLs harmless.
const workspaceSetupRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/workspace/setup',
  component: () => <Navigate to="/workspace" replace />,
})

// Doctype CRUD routes.
const doctypeRoute = createRoute({
  getParentRoute: () => workspaceLayout,
  path: '$doctype',
})

const doctypeListRoute = createRoute({
  getParentRoute: () => doctypeRoute,
  path: '/',
  component: ListPage,
  // `?record=<name>` opens that record in the list's side panel, `?new=true` opens a new record, and
  // `?edit=true` opens the record in edit mode; malformed values are dropped.
  validateSearch: parseRecordListSearch,
  // An open record or a new one starts loading its schemas before the panel mounts. Not awaited: the
  // list stays on screen and the panel shows its skeleton until they arrive.
  loaderDeps: ({ search }) => ({ opensRecord: search.new === true || Boolean(search.record) }),
  loader: ({ params, deps }) => { if (deps.opensRecord) void ensureRecordSchemas(queryClient, params.doctype) },
})

const doctypeNewRoute = createRoute({
  getParentRoute: () => doctypeRoute,
  path: 'new',
  // NewRecordRedirect first checks for an exact configured form route. If none
  // exists, the list route preloads its schema after the generic redirect.
  component: NewRecordRedirect,
})

const doctypeEditRoute = createRoute({
  getParentRoute: () => doctypeRoute,
  path: '$name',
  component: RecordOpenRedirect,
})

// Admin routes.
const adminRoute = createRoute({
  getParentRoute: () => workspaceLayout,
  path: 'admin',
})

const adminDoctypesRoute = createRoute({
  getParentRoute: () => adminRoute,
  path: 'doctypes',
  component: AdminDoctypesPage,
})

const adminPrintFormatsRoute = createRoute({
  getParentRoute: () => adminRoute,
  path: 'print-formats',
  component: AdminPrintFormatsPage,
})

const adminDoctypeNewRoute = createRoute({
  getParentRoute: () => adminRoute,
  path: 'doctypes/new',
  component: AdminDoctypeNewRedirect,
})

const adminDoctypeEditRoute = createRoute({
  getParentRoute: () => adminRoute,
  path: 'doctypes/$name',
  component: AdminDoctypeEditorPage,
})

const adminVersionsRoute = createRoute({
  getParentRoute: () => adminRoute,
  path: 'versions',
  component: AdminVersionsPage,
})

const adminPermissionsRoute = createRoute({
  getParentRoute: () => adminRoute,
  path: 'permissions',
  component: AdminPermissionsPage,
})

const adminAutomationsRoute = createRoute({
  getParentRoute: () => adminRoute,
  path: 'automations',
  component: AdminAutomationsPage,
})

const adminUsersRoute = createRoute({
  getParentRoute: () => adminRoute,
  path: 'users',
  component: AdminUsersPage,
})

const adminScriptsRoute = createRoute({
  getParentRoute: () => adminRoute,
  path: 'scripts',
  component: AdminScriptsPage,
})

const adminExtensionsRoute = createRoute({
  getParentRoute: () => adminRoute,
  path: 'extensions',
  component: AdminExtensionsPage,
})

const adminMarketplaceRoute = createRoute({
  getParentRoute: () => adminRoute,
  path: 'marketplace',
  component: AdminMarketplacePage,
})

const adminSecretsRoute = createRoute({
  getParentRoute: () => adminRoute,
  path: 'secrets',
  component: AdminSecretsPage,
})

// The retired analytics pages redirect to Insights, the only analytics entry.
// eslint-disable-next-line @typescript-eslint/only-throw-error -- TanStack redirects are thrown by design
const toInsights = () => { throw redirect({ to: '/workspace/insights', replace: true }) }

const adminAnalyticsRoute = createRoute({ getParentRoute: () => adminRoute, path: 'analytics', beforeLoad: toInsights })

const adminApprovalsRoute = createRoute({
  getParentRoute: () => adminRoute,
  path: 'approvals',
  component: AdminApprovalsPage,
})

const adminAssistantRoute = createRoute({
  getParentRoute: () => adminRoute,
  path: 'assistant',
  component: AdminAssistantPage,
})

const adminPageManifestsListRoute = createRoute({
  getParentRoute: () => adminRoute,
  path: 'page-manifests',
  component: AdminPageManifestsPage,
})

const adminPageManifestsNewRoute = createRoute({
  getParentRoute: () => adminRoute,
  path: 'page-manifests/new',
  component: AdminPageManifestEditorPage,
})

const adminPageManifestsEditRoute = createRoute({
  getParentRoute: () => adminRoute,
  path: 'page-manifests/$name',
  component: AdminPageManifestEditorPage,
})

const settingsRoute = createRoute({
  getParentRoute: () => workspaceLayout,
  path: 'settings',
  component: SettingsPage,
})

const reportsRoute = createRoute({ getParentRoute: () => workspaceLayout, path: 'reports', beforeLoad: toInsights })

const insightsComponent = lazyRouteComponent(() => import('@/routes/workspace/insights'))
const insightsRoute = createRoute({
  getParentRoute: () => workspaceLayout,
  path: 'insights',
  component: insightsComponent,
})

const insightsDashboardRoute = createRoute({
  getParentRoute: () => workspaceLayout,
  path: 'insights/$name',
  component: insightsComponent,
})

const insightsExploreRoute = createRoute({ getParentRoute: () => workspaceLayout, path: 'insights/explore', validateSearch: exploreSearchParams, component: lazyRouteComponent(() => import('@/routes/workspace/insights-explore')) })

// Old bookmarks: the Queries and Owner dashboard pages are retired into Insights.
const queriesRoute = createRoute({ getParentRoute: () => workspaceLayout, path: 'queries', beforeLoad: toInsights })
const ownerDashboardRoute = createRoute({ getParentRoute: () => workspaceLayout, path: 'owner-dashboard', beforeLoad: toInsights })

const agentsRoute = createRoute({
  getParentRoute: () => workspaceLayout,
  path: 'agents',
  component: AgentsPage,
})

const requestsInboxRoute = createRoute({
  getParentRoute: () => workspaceLayout,
  path: 'requests',
  component: RequestsInboxPage,
})

const requestDetailRoute = createRoute({
  getParentRoute: () => workspaceLayout,
  path: 'requests/$id',
  component: RequestDetailPage,
})

const moduleOverviewRoute = createRoute({
  getParentRoute: () => workspaceLayout,
  path: 'module/$module',
  component: ModuleOverviewPage,
})

const studioRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/workspace/studio',
  component: StudioPage,
})

const setupPreviewRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/workspace/setup-preview',
  component: () => <Navigate to="/signup" replace />,
})

const studioDoctypeNewRoute = createRoute({
  getParentRoute: () => workspaceLayout,
  path: 'studio/doctypes/new',
  component: AdminDoctypeEditorPage,
})

function AdminDoctypeNewRedirect() {
  return <Navigate to="/workspace/studio/doctypes/new" replace />
}

// Console login — public.
const consoleLoginRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/console/login',
  component: ConsoleLoginPage,
})

function ConsoleGate() {
  const { isAuthenticated, isLoading, checkAuth } = useConsoleAuthStore()
  useEffect(() => { checkAuth() }, [checkAuth])
  if (isLoading) return <div className="flex min-h-screen items-center justify-center"><Loader2 className="h-8 w-8 animate-spin text-muted-foreground" /></div>
  if (!isAuthenticated) return <Navigate to="/console/login" />
  return <ConsoleLayout />
}

// Console layout — protected by token auth, renders ConsoleLayout shell.
const consoleLayout = createRoute({
  getParentRoute: () => rootRoute,
  path: '/console',
  component: ConsoleGate,
})

const consoleIndexRoute = createRoute({
  getParentRoute: () => consoleLayout,
  path: '/',
  component: ConsoleDashboard,
})

const routeTree = rootRoute.addChildren([
  // The bare site root (`/`, or `/s/<site>/` under path routing) is not a page:
  // it resolves to the workspace home, where sign-in lands.
  createRoute({
    getParentRoute: () => rootRoute,
    path: '/',
    beforeLoad: () => {
      // eslint-disable-next-line @typescript-eslint/only-throw-error -- TanStack redirects are thrown by design
      throw redirect({ to: workspaceLayout.fullPath, replace: true })
    },
  }),
  loginRoute,
  // Public invitation page: no signed-in shell. Registered inline so the lint ratchet does not grow.
  createRoute({ getParentRoute: () => rootRoute, path: '/workspace/auth/invite', component: lazyRouteComponent(() => import('@/routes/workspace/auth/invite')) }),
  signupRoute,
  consoleLoginRoute,
  consoleLayout.addChildren([
    consoleIndexRoute,
  ]),
  workspaceLayout.addChildren([
    dashboardRoute,
    workspaceOnboardingRoute,
    agentsRoute,
    requestsInboxRoute,
    requestDetailRoute,
    moduleOverviewRoute,
    adminRoute.addChildren([
      adminDoctypesRoute,
      adminPrintFormatsRoute,
      adminDoctypeNewRoute,
      adminDoctypeEditRoute,
      adminVersionsRoute,
      adminPermissionsRoute,
      adminAutomationsRoute,
      adminUsersRoute,
      adminScriptsRoute,
  adminExtensionsRoute,
  adminMarketplaceRoute,
  adminSecretsRoute,
  adminAnalyticsRoute,
  adminApprovalsRoute,
  adminAssistantRoute,
  createRoute({ getParentRoute: () => adminRoute, path: 'import', component: lazy(() => import('@/routes/workspace/admin/import')) }),
  createRoute({ getParentRoute: () => adminRoute, path: 'export', component: lazy(() => import('@/routes/workspace/admin/export')) }),
  adminPageManifestsListRoute,
      adminPageManifestsNewRoute,
      adminPageManifestsEditRoute,
    ]),
    doctypeRoute.addChildren([doctypeListRoute, doctypeNewRoute, doctypeEditRoute]),
    settingsRoute,
    reportsRoute,
    insightsRoute,
    insightsExploreRoute,
    insightsDashboardRoute,
    queriesRoute,
    ownerDashboardRoute,
  ]),
  studioRoute,
  workspaceSetupRoute,
  setupPreviewRoute,
  studioDoctypeNewRoute,
])

// Auto-detect basepath for path-based site URLs (/s/:site).
function getBasepath(): string {
  const m = window.location.pathname.match(/^(\/s\/[^/]+)/)
  return m ? m[1] : ''
}

export const router = createRouter({
  routeTree,
  basepath: getBasepath(),
  defaultPreload: 'intent',
  notFoundMode: 'root',
  defaultErrorComponent: RouteError,
})

declare module '@tanstack/react-router' {
  interface Register {
    router: typeof router
  }
}
