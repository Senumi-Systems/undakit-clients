import { waitingLabel } from '@/components/approvals/approval-model'
import { Link, useRouterState } from '@tanstack/react-router'
import { useQuery } from '@tanstack/react-query'
import { Home, Menu, Plus, Search, Table } from 'lucide-react'
import { useEffect } from 'react'
import type { ModuleGroup, NavigationConfig } from '@/types/api'
import { fetchRequests } from '@/lib/api/requests'
import { humanizeIdentifier, moduleIcon, openWorkspaceNavigator, type NavIcon } from './module-navigation'
import { NavGlyph } from './NavGlyph'
import { DesignIcon } from '@/components/ui/design-icon'
import { useUIStore } from '@/lib/ui-store'
import { useBottomNavCovered } from '@/lib/bottom-nav-cover'
import { cn } from '@/lib/utils'

const RECORD_TYPE_ROUTE = '/workspace/$doctype'

type RecordType = { param: string; label: string; icon: NavIcon }

function routeIsActive(pathname: string, route: string) {
  return route === '/workspace' ? pathname === route : pathname === route || pathname.startsWith(`${route}/`)
}

/** Resolves a record type route param to its label and icon; unknown types fall back to the param text. */
function recordType(param: string, modules: ModuleGroup[]): RecordType {
  const doctype = modules.flatMap((module) => module.doctypes).find((item) => (item.resource_name || item.name) === param)
  return {
    param,
    label: doctype?.label?.trim() || humanizeIdentifier(doctype?.name ?? param),
    icon: moduleIcon(doctype?.icon, doctype?.name ?? param),
  }
}

const SLOT_CLASS = 'flex min-h-[52px] min-w-0 flex-1 flex-col items-center justify-center gap-[3px] text-[11px] font-semibold transition-colors motion-reduce:transition-none'

export function MobileBottomBar({
  navigation,
  modules = [],
  visible,
}: {
  navigation?: NavigationConfig
  /** Modules the actor may use (permission and catalog filtered). */
  modules?: ModuleGroup[]
  visible: boolean
}) {
  const pathname = useRouterState({ select: (state) => state.location.pathname })
  // The record type route param, present only on record pages (list, new, edit).
  const currentParam = useRouterState({
    select: (state) => (state.matches.find((match) => match.routeId === RECORD_TYPE_ROUTE)?.params as { doctype?: string } | undefined)?.doctype ?? null,
  })
  const lastParam = useUIStore((state) => state.lastRecordDoctype)
  const setLastRecordDoctype = useUIStore((state) => state.setLastRecordDoctype)
  const sidebarOpen = useUIStore((state) => state.sidebarOpen)
  const setSidebarOpen = useUIStore((state) => state.setSidebarOpen)
  const covered = useBottomNavCovered()
  const hasRequestsCapability = navigation?.supported_capabilities?.includes('requests.inbox.v2') ?? false
  // Same query as the sidebar's Requests item, so the dot reads one cache entry.
  const { data: requestInbox } = useQuery({
    queryKey: ['requests', 'sidebar', 'needs_action', 'approval'],
    queryFn: () => fetchRequests({ view: 'needs_action', kind: 'approval', limit: 25 }),
    enabled: hasRequestsCapability,
    staleTime: 30_000,
    refetchOnWindowFocus: true,
  })
  const hasPendingRequests = Boolean(requestInbox?.items.length || requestInbox?.next_cursor)
  const pendingRequestCount = requestInbox?.items.length ?? 0
  const pendingRequestsMore = Boolean(requestInbox?.next_cursor)

  useEffect(() => {
    if (currentParam) setLastRecordDoctype(currentParam)
  }, [currentParam, setLastRecordDoctype])

  if (!visible || covered) return null

  const recordParam = currentParam ?? lastParam
  const record = recordParam ? recordType(recordParam, modules) : null
  const onRecordPage = currentParam !== null
  const homeActive = pathname === '/workspace'
  const approvalsActive = routeIsActive(pathname, '/workspace/requests')
  // On the record list the slot shows the table icon; new and edit pages keep the record type's icon.
  const onRecordList = record !== null && pathname.replace(/\/$/, '') === `/workspace/${encodeURIComponent(record.param)}`
  const slotIcon: NavIcon = onRecordList ? Table : record?.icon ?? Home

  return (
    <nav
      aria-label="Main"
      data-mobile-bottom-bar
      className={cn(
        '@min-[761px]/app:hidden fixed inset-x-0 bottom-0 z-30 flex h-[calc(var(--undakit-mobile-bottom-bar-height)+env(safe-area-inset-bottom))] items-center justify-around border-t border-ws-line bg-ws-paper px-2 pb-[env(safe-area-inset-bottom)]',
      )}
    >
      {record ? (
        <Link to="/workspace/$doctype" params={{ doctype: record.param }} aria-current={onRecordPage ? 'page' : undefined} title={record.label} className={`${SLOT_CLASS} min-w-0 ${onRecordPage ? 'text-ws-ink' : 'text-ws-ink-3'}`}>
          <NavGlyph icon={slotIcon} size={22} /><span className="max-w-full truncate">{record.label}</span>
        </Link>
      ) : (
        <Link to="/workspace" aria-current={homeActive ? 'page' : undefined} className={`${SLOT_CLASS} ${homeActive ? 'text-ws-ink' : 'text-ws-ink-3'}`}>
          <Home className="size-[22px]" aria-hidden="true" /><span>Home</span>
        </Link>
      )}

      <button type="button" onClick={openWorkspaceNavigator} aria-haspopup="dialog" className={`${SLOT_CLASS} text-ws-ink-3`}>
        <Search className="size-[22px]" aria-hidden="true" /><span>Search</span>
      </button>

      {record ? (
        <Link to="/workspace/$doctype/new" params={{ doctype: record.param }} aria-label={`New ${record.label}`} className="flex min-h-[52px] items-center justify-center">
          <span className="grid h-11 flex-[0_0_56px] place-items-center rounded-[14px] bg-ws-action text-ws-paper"><Plus className="size-[22px]" aria-hidden="true" /></span>
        </Link>
      ) : (
        <button type="button" disabled aria-disabled="true" aria-label="New record" className="flex min-h-[52px] items-center justify-center">
          <span className="grid h-11 flex-[0_0_56px] place-items-center rounded-[14px] bg-ws-action text-ws-paper opacity-40"><Plus className="size-[22px]" aria-hidden="true" /></span>
        </button>
      )}

      {hasRequestsCapability && (
        <Link to="/workspace/requests" aria-current={approvalsActive ? 'page' : undefined} className={`${SLOT_CLASS} relative ${approvalsActive ? 'text-ws-ink' : 'text-ws-ink-3'}`}>
          <span className="relative inline-flex">
            <DesignIcon name="flag" size={22} />
            {hasPendingRequests && (
              <span aria-hidden="true" className="absolute -top-1.5 -right-2.5 grid h-4 min-w-4 place-items-center rounded-full bg-ws-amber-tint px-1 text-[10px] font-bold leading-none text-ws-amber-ink ring-2 ring-ws-paper tabular-nums">
                {waitingLabel(pendingRequestCount, pendingRequestsMore)}
              </span>
            )}
          </span>
          <span>Approvals</span>
        </Link>
      )}

      <button type="button" aria-expanded={sidebarOpen} onClick={() => setSidebarOpen(true)} className={`${SLOT_CLASS} text-ws-ink-3`}>
        <Menu className="size-[22px]" aria-hidden="true" /><span>Menu</span>
      </button>
    </nav>
  )
}
