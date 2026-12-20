import { Alert } from '@/components/ui/alert'
import { ConnectionBanner } from './ConnectionBanner'
import { Outlet, useNavigate, useRouterState } from '@tanstack/react-router'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Sidebar } from './Sidebar'
import { MenuDrawerPanel } from './MenuDrawer'
import { WorkspaceNavigator, WorkspaceNavigatorIconButton, WorkspaceNavigatorTrigger } from './WorkspaceNavigator'
import { AskAssistantHost } from '@/components/ai/AskAssistantHost'
import { AskAssistantIconButton, AskAssistantPill } from '@/components/ai/AskAssistantButton'
import { useAskAssistantStore } from '@/lib/ask-assistant-store'
import { useUIStore } from '@/lib/ui-store'
import { useBottomNavCovered } from '@/lib/bottom-nav-cover'
import { usePhoneZoom } from '@/lib/phone-view'
import { getSitePrefix, sitePath } from '@/lib/basepath'
import { readSessionValue, writeSessionValue } from '@/lib/browser-storage'
import { canBuildWorkspace } from '@/lib/workspace-setup-access'
import { applicationCatalogQueryKey, doctypesQueryKey, fetchApplicationCatalog, fetchDoctypes, fetchNavigation, navigationQueryKey } from '@/lib/api/system'
import { Button } from '@/components/ui/button'
import { Menu } from 'lucide-react'
import { Toaster } from '@/components/ui/toast'
import { Suspense, useEffect, useMemo, useRef, useState } from 'react'
import { loadRuntimeConfig } from '@/lib/runtime-config'
import { removeStaleWorkspaceQueries } from '@/lib/workspace-cache'
import { readTenantNotifications, writeTenantNotifications } from '@/lib/notification-storage'
import { attachRealtimeInvalidation, invalidateWorkspaceProjections, RealtimeConnectionProvider, type RealtimeEvent } from '@/lib/realtime'
import type { RealtimeConnectionState } from '@/types/api'
import { mergeRealtimeNotification, shellVisibilityClasses } from './root-layout-helpers'
import { useRegisterScreenShown } from '@/lib/register-chrome'
import { NotificationsMenu } from './NotificationsPopover'
import { fetchPageManifests } from '@/lib/api/page-manifests'
import { hasAdminAccess } from '@/lib/admin-access'
import { api } from '@/lib/api/client'
import type { ConfigVersion } from '@/lib/api/system'
import { SettingsShell } from './SettingsTabs'
import { AdminAccessGate } from './AdminAccessGate'
import { isSettingsTabPath } from './settings-sections'
import { BusinessCatalogContext } from '@/lib/business-catalog-context'
import { WorkspaceModulesContext } from '@/lib/workspace-modules-context'
import { MobileBottomBar } from './MobileBottomBar'
import { AccountMenu, KeyboardShortcutsButton, KeyboardShortcutsDialog, TopBarBreadcrumb, WorkspaceMenu } from './TopBarChrome'
import { IconButton } from '@/components/ui/icon-button'
import { catalogNavigationModules, humanizeIdentifier, screenDisplayLabel } from './module-navigation'
import { useAuthStore } from '@/lib/auth-store'

function WorkspaceRouteFallback() {
  return (
    <div className="flex min-h-full items-center justify-center bg-background px-6">
      <div className="w-full max-w-sm rounded-2xl border bg-card px-6 py-8 text-center shadow-sm">
        <div className="mx-auto h-7 w-7 animate-spin rounded-full border-2 border-muted border-t-foreground" aria-hidden="true" />
        <div className="mt-3" role="status" aria-live="polite">
          <p className="text-sm font-medium">Loading page</p>
          <p className="mt-1 text-sm text-muted-foreground">Preparing the workspace view.</p>
        </div>
      </div>
    </div>
  )
}

export function RootLayout() {
  const { sidebarOpen, setSidebarOpen, activeModule, setActiveModule, setShellMode } = useUIStore()
  const routerState = useRouterState()
  const navigate = useNavigate()
  const pathname = routerState.location.pathname
  const isOnboardingRoute = pathname === '/workspace' || pathname.endsWith('/onboarding')
  const isAuthRoute = pathname.startsWith('/workspace/auth/')
  const isSettingsTabRoute = isSettingsTabPath(pathname)
  const runtime = useMemo(() => loadRuntimeConfig(), [])
  const [realtime, setRealtime] = useState<RealtimeConnectionState>({ state: runtime.realtimeBaseUrl ? 'connecting' : 'offline' })
  const visibleRealtime: RealtimeConnectionState = isAuthRoute
    ? { state: 'offline', detail: 'Sign in to receive live updates' }
    : realtime
  const [notificationState, setNotificationState] = useState<{ scope: string; items: RealtimeEvent[] }>({ scope: '', items: [] })
  // The document zoom for "Desktop site" phones is applied once on the root route (PhoneZoom); the app root only
  // needs the level to keep its height equal to the screen.
  const phoneZoomLevel = usePhoneZoom()
  // The Ask Assistant sheet on phones covers the bottom bar; a folded chip does not.
  const mobileChatOpen = useAskAssistantStore((state) => state.open && !state.minimised)
  const bottomNavCovered = useBottomNavCovered()
  const [setupNudgeDismissed, setSetupNudgeDismissed] = useState(() => readSessionValue('undakit_setup_nudge_dismissed') === '1')
  const lastRealtimeState = useRef<RealtimeConnectionState['state']>(realtime.state)
  const queryClient = useQueryClient()
  const { user: authUser } = useAuthStore()
  const { data: navigation } = useQuery({
    queryKey: navigationQueryKey(),
    queryFn: fetchNavigation,
    staleTime: 5 * 60_000,
  })
  // AuthGuard has already verified this actor before rendering the workspace.
  // Use the session identity to start independent catalog reads alongside nav.
  const actorId = authUser?.name ?? navigation?.user?.name ?? ''
  const tenantCatalogQuery = useQuery({
    queryKey: ['application-catalog', `${runtime.apiBaseUrl}|${navigationQueryKey()[1]}`, actorId, 'tenant-bootstrap'],
    queryFn: ({ signal }) => fetchApplicationCatalog(undefined, signal),
    enabled: Boolean(actorId) && !isAuthRoute,
    staleTime: 30_000,
  })
  const tenantCatalog = tenantCatalogQuery.data
  // The workspace stays on the tenant's default business scope; the account menu does not switch it.
  const activeScope = tenantCatalog?.business_scope
  const selectedCatalogQuery = useQuery({
    queryKey: activeScope ? applicationCatalogQueryKey(activeScope, actorId) : ['application-catalog', 'not-ready'],
    queryFn: ({ signal }) => activeScope ? fetchApplicationCatalog(activeScope, signal) : Promise.reject(new Error('Business scope is not ready')),
    enabled: Boolean(actorId) && activeScope?.kind === 'legal_entity' && !isAuthRoute,
    staleTime: 30_000,
  })
  const applicationCatalog = activeScope?.kind === 'legal_entity' ? selectedCatalogQuery.data : tenantCatalog
  const catalogError = activeScope?.kind === 'legal_entity' ? selectedCatalogQuery.error : tenantCatalogQuery.error
  const doctypesQuery = useQuery({
    queryKey: doctypesQueryKey(),
    queryFn: fetchDoctypes,
    enabled: Boolean(actorId) && !isAuthRoute,
    staleTime: 5 * 60_000,
  })
  const doctypeOwnership = useMemo(
    () => new Map((doctypesQuery.data ?? []).map((doctype) => [doctype.name, { module_owner_id: doctype.module_owner_id }])),
    [doctypesQuery.data],
  )
  const availableNavigationModules = useMemo(() => {
    if (!navigation?.modules || !applicationCatalog || !doctypesQuery.data) return []
    return catalogNavigationModules(navigation.modules, applicationCatalog.modules.map((module) => module.id), doctypeOwnership)
  }, [applicationCatalog, navigation?.modules, doctypeOwnership, doctypesQuery.data])
  const activeScopeKey = activeScope ? `${activeScope.tenant_id}:${activeScope.kind}:${activeScope.kind === 'legal_entity' ? activeScope.legal_entity_id : ''}` : 'unresolved'
  const tenantActorScope = `${navigationQueryKey()[1]}::${navigation?.user?.name ?? ''}::${activeScopeKey}`
  const canBuild = canBuildWorkspace(navigation)
  const shouldCheckSetupDraft = Boolean(
    navigation && canBuild && !navigation.modules?.length && pathname.startsWith('/workspace') && !isOnboardingRoute,
  )
  const { data: setupVersions } = useQuery({
    queryKey: ['admin', 'versions', navigationQueryKey()[1]],
    queryFn: async () => (await api.get<any[]>('/api/system/config/versions')) as ConfigVersion[],
    enabled: shouldCheckSetupDraft,
    staleTime: 15_000,
  })
  const hasSetupDraft = setupVersions?.some((version) => version.status === 'Draft') ?? false
  const isVersionsPage = pathname.endsWith('/workspace/admin/versions')
  const notifications = notificationState.scope === tenantActorScope
    ? notificationState.items
    : readTenantNotifications(tenantActorScope)
  const unreadNotifications = notifications.filter((item) => item.read !== true).length
  useEffect(() => {
    if (notificationState.scope === tenantActorScope) {
      writeTenantNotifications(tenantActorScope, notificationState.items)
    }
  }, [notificationState, tenantActorScope])
  const previousTenantActorScope = useRef(tenantActorScope)
  useEffect(() => {
    if (previousTenantActorScope.current === tenantActorScope) return
    previousTenantActorScope.current = tenantActorScope
    // Keep the active tenant's navigation query so capabilities and actor
    // identity can load while discarding every stale workspace projection.
    removeStaleWorkspaceQueries(queryClient, navigationQueryKey()[1])
  }, [queryClient, tenantActorScope])

  // Notification hrefs carry the /s/:site prefix; the router adds its own basepath.
  const openNotificationHref = (href: string) => {
    const prefix = getSitePrefix()
    navigate({ to: prefix && href.startsWith(`${prefix}/`) ? href.slice(prefix.length) : href })
  }

  const { data: pageManifests = [] } = useQuery({
    queryKey: ['page-manifests'],
    queryFn: fetchPageManifests,
    // The screen list is admin-only; other actors would get a guaranteed 403.
    enabled: hasAdminAccess(navigation),
    staleTime: 5 * 60_000,
  })

  const currentModuleLabel = availableNavigationModules.find((group) => group.module === activeModule)?.label

  const mobilePageTitle = useMemo(() => {
    if (pathname === '/workspace') return 'Home'

    const segments = pathname.split('/').filter(Boolean).slice(1)
    const routeSegment = segments[0] ? `/${decodeURIComponent(segments[0])}` : ''
    const configuredScreen = pageManifests.find((page) => page.route.replace(/\/$/, '') === routeSegment)
    if (configuredScreen) return screenDisplayLabel(configuredScreen.label, configuredScreen.name, configuredScreen.route)

    const doctype = navigation?.modules.flatMap((module) => module.doctypes)
      .find((item) => item.resource_name === segments[0] || item.name === decodeURIComponent(segments[0] || ''))
    if (doctype) {
      if (segments[1] === 'new') return `New ${doctype.label}`
      if (segments[1]) return decodeURIComponent(segments[1])
      return doctype.label
    }

    return humanizeIdentifier(segments.at(-1) || 'Workspace')
  }, [navigation?.modules, pageManifests, pathname])

  useEffect(() => {
    if (!pathname.startsWith('/workspace')) return

    if (pathname.startsWith('/workspace/admin')) {
      setShellMode('advanced')
      setActiveModule(null)
      return
    }

    setShellMode('simple')

    const [, , doctype] = pathname.split('/')
    if (!doctype || !availableNavigationModules.length) {
      setActiveModule(null)
      return
    }

    const decodedDoctype = decodeURIComponent(doctype)
    const module = availableNavigationModules.find((group) =>
      group.doctypes.some((item) => item.name === decodedDoctype),
    )
    setActiveModule(module?.module ?? null)
  }, [availableNavigationModules, pathname, setActiveModule, setShellMode])

  useEffect(() => {
    if (isAuthRoute || !navigation?.user?.name) return
    return attachRealtimeInvalidation(runtime.realtimeBaseUrl, queryClient, setRealtime)
  }, [isAuthRoute, runtime.realtimeBaseUrl, queryClient, tenantActorScope, navigation?.user?.name])

  useEffect(() => {
    if (visibleRealtime.state !== 'connected' || lastRealtimeState.current === 'connected') {
      lastRealtimeState.current = visibleRealtime.state
      return
    }
    lastRealtimeState.current = visibleRealtime.state
    void invalidateWorkspaceProjections(queryClient)
  }, [queryClient, visibleRealtime.state])

  useEffect(() => {
    const onNotification = (event: Event) => {
      const detail = (event as CustomEvent<RealtimeEvent>).detail
      if (!detail) return
      setNotificationState((current) => {
        const currentItems = current.scope === tenantActorScope ? current.items : readTenantNotifications(tenantActorScope)
        const merged = mergeRealtimeNotification(currentItems, detail)
        return { scope: tenantActorScope, items: merged.items }
      })
    }
    window.addEventListener('undakit:realtime-notification', onNotification as EventListener)
    return () => window.removeEventListener('undakit:realtime-notification', onNotification as EventListener)
  }, [tenantActorScope])

  // A register needs the full width below desktop; the menu button stays.
  const compactChrome = useRegisterScreenShown()
  const shell = shellVisibilityClasses(compactChrome)
  const showSetupNudge = Boolean(
    navigation && canBuild && applicationCatalog && !catalogError && !availableNavigationModules.length &&
    pathname.startsWith('/workspace') && !isOnboardingRoute && !setupNudgeDismissed && !isVersionsPage && hasSetupDraft,
  )

  const notificationProps = {
    notifications,
    unreadCount: unreadNotifications,
    onMarkAllRead: () => setNotificationState({ scope: tenantActorScope, items: notifications.map((item) => ({ ...item, read: true })) }),
    onMarkRead: (target: RealtimeEvent) => setNotificationState({ scope: tenantActorScope, items: notifications.map((item) => (item === target ? { ...item, read: true } : item)) }),
    onOpenHref: openNotificationHref,
  }

  return (
    <RealtimeConnectionProvider value={visibleRealtime}>
      <div data-app-root="" className="@container/app flex h-dvh overflow-hidden bg-background" style={phoneZoomLevel === 1 ? undefined : { height: `calc(100dvh / ${phoneZoomLevel})` }}>
      <a href="#main-content" className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-[70] focus:rounded-lg focus:bg-ws-paper focus:px-3 focus:py-2 focus:text-sm focus:font-bold focus:text-ws-ink focus:shadow-lg">Skip to content</a>
      <div className={shell.sidebar}>
        <Sidebar modulesOverride={availableNavigationModules} />
      </div>

      <MenuDrawerPanel modulesOverride={availableNavigationModules} />

      <WorkspaceNavigator
        modules={availableNavigationModules}
        screens={pageManifests.filter((screen) => screen.status !== 'retired')}
        onChoose={(module) => {
          if (module) setActiveModule(module)
          setSidebarOpen(false)
        }}
      />

      {/* Main content */}
      <main id="main-content" tabIndex={-1} className={`@container/ws relative flex-1 overflow-auto outline-none ${!isAuthRoute && !isOnboardingRoute && !mobileChatOpen && !compactChrome && !bottomNavCovered ? 'pb-[calc(var(--undakit-mobile-bottom-bar-height)+env(safe-area-inset-bottom))] @min-[761px]/app:pb-0' : ''}`}>
        <header className={`sticky top-0 z-30 hidden h-[52px] items-center gap-2.5 border-b border-ws-line bg-ws-paper px-4 ${shell.desktopTopBar}`}>
          <IconButton label="Open menu" tone="strong" className={shell.menuButton} icon={<Menu />} onClick={() => setSidebarOpen(true)} />
          <WorkspaceMenu placement="desktop" />
          <TopBarBreadcrumb module={currentModuleLabel} page={mobilePageTitle} />
          <div className="ml-auto flex shrink-0 items-center gap-2.5">
            <WorkspaceNavigatorTrigger />
            <AskAssistantPill />
            <KeyboardShortcutsButton />
            <NotificationsMenu placement="desktop" {...notificationProps} />
            <AccountMenu placement="desktop" />
          </div>
        </header>
        {/* Mobile header bar */}
        <header className={`sticky top-0 z-30 flex h-[var(--undakit-mobile-topbar-height)] items-center gap-2 border-b border-ws-line bg-ws-paper px-2 ${shell.mobileTopBar}`}>
          <IconButton label="Open menu" tone="strong" icon={<Menu />} expanded={sidebarOpen} onClick={() => setSidebarOpen(true)} />
          <WorkspaceMenu placement="phone" />
          <div className="undakit-mobile-status ml-auto flex shrink-0 items-center gap-1">
            <AskAssistantIconButton />
            <WorkspaceNavigatorIconButton />
            <NotificationsMenu placement="phone" {...notificationProps} />
            <AccountMenu placement="phone" />
          </div>
        </header>
        {/* The till draws its own banner under its header, so the workspace bar is skipped there. */}
        {!compactChrome && <ConnectionBanner />}
        {showSetupNudge && (
          <div className="border-b bg-primary/5 px-4 py-3" role="status">
            <div className="mx-auto flex max-w-7xl flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <p className="text-sm font-semibold">Your setup draft is ready to review.</p>
                <p className="mt-1 text-sm text-muted-foreground">Check the tables and access before you turn them on.</p>
              </div>
              <div className="flex shrink-0 items-center gap-2">
                <a href={sitePath('/workspace/admin/versions')} className="inline-flex h-9 items-center justify-center rounded-md bg-primary px-3 text-sm font-medium text-primary-foreground shadow transition-colors hover:bg-primary/90">Review changes</a>
                <Button size="sm" variant="ghost" onClick={() => { writeSessionValue('undakit_setup_nudge_dismissed', '1'); setSetupNudgeDismissed(true) }}>Later</Button>
              </div>
            </div>
          </div>
        )}
        {catalogError && (
          <Alert className="rounded-none border-x-0 border-t-0" summary="The authorized module catalog could not be loaded." next="Workspace modules are hidden until the catalog is available." />
        )}
        <BusinessCatalogContext.Provider value={applicationCatalog ?? null}>
        <WorkspaceModulesContext.Provider value={applicationCatalog && doctypeOwnership ? availableNavigationModules : null}>
        <Suspense fallback={<WorkspaceRouteFallback />}>
          <AdminAccessGate pathname={pathname}>
          {isSettingsTabRoute ? (
            <SettingsShell>
              <Outlet />
            </SettingsShell>
          ) : <Outlet />}
          </AdminAccessGate>
        </Suspense>
        </WorkspaceModulesContext.Provider>
        </BusinessCatalogContext.Provider>
      </main>

      {/* Toast notifications */}
      <Toaster />

      <KeyboardShortcutsDialog />
      <AskAssistantHost />


      <MobileBottomBar
        navigation={navigation}
        modules={availableNavigationModules}
        visible={!isAuthRoute && !isOnboardingRoute && !pathname.endsWith('/new') && !mobileChatOpen && !compactChrome}
      />

      </div>
    </RealtimeConnectionProvider>
  )
}
