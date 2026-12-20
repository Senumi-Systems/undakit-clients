import { useQuery } from '@tanstack/react-query'
import { fetchExploreCatalog, fetchSavedReports } from '@/lib/api/explore'
import { fetchNavigation, navigationQueryKey } from '@/lib/api/system'
import { hasAdminAccess } from '@/lib/admin-access'
import { savedEntries } from './explore-reports'

/** The saved Explore reports the caller can see, as picker entries, with the signed-in user's name and whether they may share. */
export function useSavedReports(today: string) {
  const navigation = useQuery({ queryKey: navigationQueryKey(), queryFn: fetchNavigation, staleTime: 5 * 60_000 })
  const reports = useQuery({ queryKey: ['explore', 'reports'], queryFn: ({ signal }) => fetchSavedReports(signal), staleTime: 30_000, retry: false })
  const catalog = useCatalogRecords()
  const list = reports.data ?? []
  const me = navigation.data?.user.name ?? ''
  return { reports: list, entries: savedEntries(list, me, catalog.data ?? [], today), me, isAdmin: hasAdminAccess(navigation.data) }
}

/** The explore catalog the saved reports and the Explore page share. */
export function useCatalogRecords() {
  return useQuery({ queryKey: ['explore', 'catalog'], queryFn: ({ signal }) => fetchExploreCatalog(signal), staleTime: 60_000, retry: false })
}
