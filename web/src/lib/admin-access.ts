import { useQuery } from '@tanstack/react-query'
import { fetchNavigation, navigationQueryKey } from '@/lib/api/system'
import { settingsSections } from '@/components/layout/settings-sections'
import type { NavigationConfig } from '@/types/api'

/** The Engine advertises `admin_capabilities` only to actors it lets administer the workspace, so an empty list means "no admin surfaces". Studio never checks role names. */
export function hasAdminAccess(navigation: Pick<NavigationConfig, 'admin_capabilities'> | undefined): boolean {
  return (navigation?.admin_capabilities?.length ?? 0) > 0
}

const ADMIN_PREFIXES = ['/workspace/admin', '/workspace/settings']
const OPEN_PATHS = settingsSections.filter((section) => section.always).map((section) => section.to)

const under = (pathname: string, prefix: string) => pathname === prefix || pathname.startsWith(`${prefix}/`)

/** Settings and admin routes need the admin capability, except sections the settings menu shows to everyone. */
export function isAdminOnlyPath(pathname: string): boolean {
  if (OPEN_PATHS.some((path) => under(pathname, path))) return false
  return ADMIN_PREFIXES.some((prefix) => under(pathname, prefix))
}

/** Shares the navigation query the shell already runs, so it adds no request. */
export function useAdminAccess(): { isLoading: boolean; isAdmin: boolean } {
  const navigation = useQuery({ queryKey: navigationQueryKey(), queryFn: fetchNavigation, staleTime: 5 * 60_000 })
  return { isLoading: navigation.isLoading, isAdmin: hasAdminAccess(navigation.data) }
}
