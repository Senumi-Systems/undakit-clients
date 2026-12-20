import { useRouterState } from '@tanstack/react-router'
import { useQuery } from '@tanstack/react-query'
import { useEffect, useMemo, useState } from 'react'
import { fetchNavigation, navigationQueryKey } from '@/lib/api/system'
import type { ModuleGroup } from '@/types/api'
import { fetchPageManifests } from '@/lib/api/page-manifests'
import { hasAdminAccess } from '@/lib/admin-access'
import { fetchRequests } from '@/lib/api/requests'
import { getFavorites } from '@/lib/recent-doctypes'
import { useInsightsAccess } from './insights-access'
import { humanizeIdentifier, isDistinctWorkflowScreen, moduleRegisterEntries, screenBelongsToModule, sidebarDoctypes, sortModulesForNavigation, splitSettingsOnlyModules, workspaceRoute } from './module-navigation'

export const doctypeLabel = (doctype: { name: string; label?: string }) => doctype.label?.trim() || humanizeIdentifier(doctype.name)
export const doctypeRoute = (doctype: { name: string; resource_name?: string }) => `/workspace/${encodeURIComponent(doctype.resource_name || doctype.name)}`

// The /s/<site> prefix is not part of the workspace route. The router strips it from location state; this keeps the check safe if it does not.
const SITE_PREFIX = /^\/s\/[^/]+(?=\/workspace(\/|$))/i

/** Whether `route` is the current page or sits below it. Case and the site prefix are ignored, so `/workspace/customer` and `/s/acme/workspace/Customer` both match `/workspace/Customer`. */
export function routeIsActive(pathname: string, route: string) {
  const current = pathname.replace(SITE_PREFIX, '').toLowerCase()
  const normalizedRoute = route.replace(/\/$/, '').toLowerCase()
  // Home is the workspace root only; every other route sits below it and must not light Home.
  if (normalizedRoute === '/workspace') return current === normalizedRoute
  return current === normalizedRoute || current.startsWith(`${normalizedRoute}/`)
}

/** Splits screens by the module group they belong to. A screen sits under each group its `module` names; one whose module has no group is headless. */
export function groupScreensByModule<T extends { module: string }>(screens: T[], modules: ModuleGroup[]) {
  return {
    headless: screens.filter((screen) => !modules.some((module) => screenBelongsToModule(screen.module, module))),
    inModule: (module: ModuleGroup) => screens.filter((screen) => screenBelongsToModule(screen.module, module)),
  }
}

/** Navigation for the desktop rail, the phone sheet and the menu drawer: one query, one set of groups. */
export function useSidebarModel({ modulesOverride }: { modulesOverride?: ModuleGroup[] }) {
  const { data, isLoading } = useQuery({
    queryKey: navigationQueryKey(),
    queryFn: fetchNavigation,
    // Share the shell's navigation result instead of refetching when a drawer
    // or sidebar remounts. Server events invalidate this projection as needed.
    staleTime: 5 * 60_000,
    refetchOnWindowFocus: true,
  })
  // Settings, API Docs and the screen list are administrator surfaces; the Engine
  // advertises `admin_capabilities` only to actors who may use them.
  const isAdmin = hasAdminAccess(data)
  const { data: screens = [] } = useQuery({
    queryKey: ['page-manifests'],
    queryFn: fetchPageManifests,
    enabled: isAdmin,
    staleTime: 5 * 60_000,
    refetchOnWindowFocus: true,
  })
  const hasRequestsCapability = data?.supported_capabilities?.includes('requests.inbox.v2') ?? false
  const { data: requestInbox } = useQuery({
    queryKey: ['requests', 'sidebar', 'needs_action', 'approval'],
    queryFn: () => fetchRequests({ view: 'needs_action', kind: 'approval', limit: 25 }),
    enabled: hasRequestsCapability,
    staleTime: 30_000,
    refetchOnWindowFocus: true,
  })
  const hasPendingRequests = Boolean(requestInbox?.items.length || requestInbox?.next_cursor)
  // The count pill: the page's rows, with "+" when the inbox has more pages.
  const pendingRequestCount = requestInbox?.items.length ?? 0
  const pendingRequestsMore = Boolean(requestInbox?.next_cursor)

  const [favorites, setFavorites] = useState(getFavorites())
  const pathname = useRouterState({ select: (state) => state.location.pathname })

  useEffect(() => {
    const onStorage = () => {
      setFavorites(getFavorites())
    }
    window.addEventListener('storage', onStorage)
    const interval = setInterval(onStorage, 5000)
    return () => {
      window.removeEventListener('storage', onStorage)
      clearInterval(interval)
    }
  }, [])


  const modules = modulesOverride ?? data?.modules ?? []
  const { work: workModules, settings: settingsDoctypes } = useMemo(() => splitSettingsOnlyModules(sortModulesForNavigation(modules)), [modules])
  const navigationModules = workModules
  const doctypeCount = navigationModules.reduce((total, module) => total + module.doctypes.filter((doctype) => !doctype.is_child).length, 0)
  // One module reads best as its record list; several are grouped by module.
  const isFlatNavigation = navigationModules.length <= 1 && doctypeCount <= 12
  const currentModuleRoute = pathname.startsWith('/workspace/module/')
    ? decodeURIComponent(pathname.slice('/workspace/module/'.length).split('/')[0])
    : null
  const activeModule = navigationModules.find((module) => module.module === currentModuleRoute || module.doctypes.some((doctype) =>
    routeIsActive(pathname, `/workspace/${encodeURIComponent(doctype.resource_name || doctype.name)}`),
  ))
  // A configured screen is navigable while it is draft or active. Only
  // explicitly retired screens should disappear from the workspace menu.
  const registerEntries = useMemo(() => moduleRegisterEntries(navigationModules, data?.views, screens), [navigationModules, data?.views, screens])
  // A module with no sidebar page and no register entry renders nothing, so the Data heading needs at least one that does.
  const dataModules = navigationModules.filter((module) => sidebarDoctypes(module).length > 0 || registerEntries.has(module.module))
  const insights = useInsightsAccess()
  const showInsights = insights.explore || insights.dashboards
  // A register is listed once, as its module's row, so the screen list leaves its route out.
  const registerRoutes = new Set([...registerEntries.values()].map((entry) => entry.route))
  const visibleScreens = screens.filter(isDistinctWorkflowScreen).filter((screen) => !registerRoutes.has(workspaceRoute(screen.route)))
  // A view screen sits in its module's group, after the record pages. A screen whose module has no group is listed at the top, without a heading.
  const { headless: headlessScreens, inModule: screensIn } = groupScreensByModule(visibleScreens, dataModules)


  return {
    data, isLoading, isAdmin, screens, hasRequestsCapability, hasPendingRequests, pendingRequestCount, pendingRequestsMore, favorites, pathname,
    navigationModules, settingsDoctypes, dataModules, registerEntries, isFlatNavigation, activeModule,
    insights, showInsights, visibleScreens, headlessScreens, screensIn,
  }
}
