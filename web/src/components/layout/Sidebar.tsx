import { Link, useRouterState } from '@tanstack/react-router'
import { waitingLabel } from '@/components/approvals/approval-model'
import type { ModuleGroup } from '@/types/api'
import { useUIStore } from '@/lib/ui-store'
import { cn } from '@/lib/utils'
import { Fragment, useEffect, useId } from 'react'
import {
  BarChart3,
  PanelLeftClose,
  PanelLeft,
  ChevronDown,
  Star,
  MonitorPlay,
  SquarePlus,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { DesignIcon } from '@/components/ui/design-icon'
import { Separator } from '@/components/ui/separator'
import { Tooltip } from '@/components/ui/tooltip'
import { Skeleton } from '@/components/ui/skeleton'
import { recordDoctypeVisit } from '@/lib/recent-doctypes'
import { AssistantMark } from '@/components/ui/AssistantMark'
import { sitePath } from '@/lib/basepath'
import { isTypingTarget } from './keyboard-shortcuts'
import { doctypeLabel, doctypeRoute, routeIsActive, useSidebarModel } from './sidebar-model'
import { doctypePageIcon, humanizeIdentifier, pagesBesideRegister, registerEntryIcon, screenDisplayLabel, sidebarDoctypes, type NavIcon, type RegisterEntry } from './module-navigation'
import { NavGlyph } from './NavGlyph'
import type { PageManifestListEntry } from '@/lib/api/page-manifests'


function NavItem({
  to,
  params,
  children,
  collapsed,
  label,
  onNavigate,
}: {
  to: string
  params?: Record<string, string>
  children: React.ReactNode
  collapsed: boolean
  label?: string
  onNavigate?: () => void
}) {
  const routerState = useRouterState()
  const { setSidebarOpen } = useUIStore()
  const isAdminSettings = to === '/workspace/settings' && routerState.location.pathname.startsWith('/workspace/admin')
  const normalizedPath = to.replace(/\/$/, '')
  const isActive = routeIsActive(routerState.location.pathname, to) || isAdminSettings ||
    (params && routerState.location.pathname.startsWith(normalizedPath))

  return (
    <>
      {collapsed && label ? (
        <Tooltip label={label}>
          <Link
            to={to as any}
            params={params as any}
            activeOptions={to === '/workspace' ? { exact: true } : undefined}
            aria-label={label}
            aria-current={isActive ? 'page' : undefined}
            data-sidebar-rail-item
            className={cn(
              'relative flex size-10 min-h-10 touch:size-12 touch:min-h-12 items-center justify-center gap-3 rounded-lg px-0 text-sm font-medium text-ws-ink hover:bg-ws-paper/60 [&_svg]:text-ws-ink-3 transition-colors whitespace-nowrap motion-reduce:transition-none',
              isActive && 'bg-ws-paper font-bold text-ws-ink [&_svg]:text-ws-ink',
            )}
            onClick={() => { onNavigate?.(); setSidebarOpen(false) }}
          >
            {children}
          </Link>
        </Tooltip>
      ) : (
        <Link
          to={to as any}
          params={params as any}
          activeOptions={to === '/workspace' ? { exact: true } : undefined}
          aria-label={label}
          aria-current={isActive ? 'page' : undefined}
          data-sidebar-rail-item
          className={cn(
            'relative flex min-h-[34px] touch:min-h-12 items-center gap-2.5 rounded-lg px-2.5 text-sm font-medium text-ws-ink hover:bg-ws-paper/60 [&_svg]:text-ws-ink-3 transition-colors whitespace-nowrap motion-reduce:transition-none',
            isActive && 'bg-ws-paper font-bold text-ws-ink [&_svg]:text-ws-ink',
            collapsed && 'justify-center px-0',
          )}
          onClick={() => { onNavigate?.(); setSidebarOpen(false) }}
        >
          {children}
        </Link>
      )}
    </>
  )
}


/** A register view as an ordinary row of its module, after the record pages. */
function RegisterRow({ entry, Icon, collapsed }: { entry: RegisterEntry; Icon: NavIcon; collapsed: boolean }) {
  return (
    <NavItem to={entry.route} collapsed={collapsed} label={entry.label}>
      <NavGlyph icon={Icon} size={18} className="shrink-0" />
      {!collapsed && <span className="min-w-0 flex-1 truncate">{entry.label}</span>}
    </NavItem>
  )
}

/** The one row look for links and buttons that are not a NavItem (screens, API Docs). Matches NavItem. */
function navRowClass(active: boolean, collapsed: boolean) {
  return cn(
    'relative flex min-h-[34px] touch:min-h-12 items-center gap-2.5 rounded-lg px-2.5 text-sm font-medium text-ws-ink transition-colors hover:bg-ws-paper/60 [&_svg]:text-ws-ink-3 motion-reduce:transition-none',
    active && 'bg-ws-paper font-bold text-ws-ink [&_svg]:text-ws-ink',
    collapsed && 'mx-auto size-10 min-h-10 touch:size-12 touch:min-h-12 justify-center px-0',
  )
}

/** A module header and its pages. Each group toggles on its own; a stored choice wins, and groups start open. */
function NavGroup({ groupId, label, collapsed = false, children }: { groupId: string; label: string; collapsed?: boolean; children: React.ReactNode }) {
  const stored = useUIStore((state): boolean | undefined => state.moduleGroupOpen[groupId])
  const setModuleGroupOpen = useUIStore((state) => state.setModuleGroupOpen)
  const open = stored ?? true
  const contentId = useId()
  // The collapsed rail shows the pages' icons only: no header, no state to toggle.
  if (collapsed) return <div className="space-y-0.5">{children}</div>
  return (
    <div className="mt-2.5 first:mt-0.5 space-y-0.5">
      <button
        type="button"
        aria-expanded={open}
        aria-controls={contentId}
        onClick={() => setModuleGroupOpen(groupId, !open)}
        className="flex min-h-[30px] touch:min-h-12 w-full items-center justify-between gap-1.5 rounded-md px-2 text-xs font-semibold text-ws-ink-3 transition-colors hover:bg-ws-paper/60 motion-reduce:transition-none"
      >
        <span className="min-w-0 flex-1 truncate text-left">{label}</span>
        <ChevronDown className={cn('h-4 w-4 shrink-0 transition-transform motion-reduce:transition-none', open ? 'rotate-0' : '-rotate-90')} />
      </button>
      <div id={contentId} hidden={!open} className="space-y-0.5">{children}</div>
    </div>
  )
}

export function Sidebar({ mobile = false, modulesOverride }: { mobile?: boolean; modulesOverride?: ModuleGroup[] }) {
  const { isLoading, isAdmin, hasRequestsCapability, hasPendingRequests, pendingRequestCount, pendingRequestsMore, favorites, pathname, settingsDoctypes, dataModules, registerEntries, isFlatNavigation, insights, showInsights, headlessScreens, screensIn } = useSidebarModel({ modulesOverride })
  const { sidebarCollapsed, setSidebarCollapsed, setSidebarOpen } = useUIStore()
  const collapsed = mobile ? false : sidebarCollapsed

  // `[` collapses or expands the desktop sidebar. Typing and modifier chords are left alone.
  useEffect(() => {
    if (mobile) return
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== '[' || event.ctrlKey || event.metaKey || event.altKey || event.shiftKey) return
      if (isTypingTarget(event.target) || typeof window.matchMedia !== 'function' || !window.matchMedia('(min-width: 1024px)').matches) return
      setSidebarCollapsed(!sidebarCollapsed)
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [mobile, sidebarCollapsed, setSidebarCollapsed])

  const handleRailKeyDown = (event: React.KeyboardEvent<HTMLElement>) => {
    if (!collapsed) return
    const target = event.target instanceof HTMLElement ? event.target.closest<HTMLElement>('[data-sidebar-rail-item]') : null
    if (!target) return
    if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return
    const items = Array.from(event.currentTarget.querySelectorAll<HTMLElement>('[data-sidebar-rail-item]'))
    const index = items.indexOf(target)
    if (index < 0 || items.length < 2) return
    event.preventDefault()
    const direction = event.key === 'ArrowDown' ? 1 : -1
    items[(index + direction + items.length) % items.length]?.focus()
  }

  const renderScreen = (screen: PageManifestListEntry) => {
    const label = screenDisplayLabel(screen.label, screen.name, screen.route)
    const route = `/workspace${screen.route}`
    const active = pathname === route
    const link = (
      <a
        href={sitePath(route)}
        aria-current={active ? 'page' : undefined}
        aria-label={label}
        data-sidebar-nav-item
        data-sidebar-rail-item
        onClick={() => setSidebarOpen(false)}
        className={navRowClass(active, collapsed)}
      >
        <MonitorPlay className="h-4 w-4 shrink-0" />
        {!collapsed && <span className="min-w-0 flex-1 truncate text-left" title={label}>{label}</span>}
      </a>
    )
    // The rail shows the name as a tooltip; the expanded row already shows it.
    return collapsed ? <Tooltip key={screen.name} label={label}>{link}</Tooltip> : <Fragment key={screen.name}>{link}</Fragment>
  }

  return (
    <aside
      onKeyDown={handleRailKeyDown}
      className={cn(
        'relative flex h-full flex-col border-r border-ws-line bg-ws-surface-2 text-sidebar-foreground transition-all duration-200 motion-reduce:transition-none',
        mobile ? 'w-full border-r-0' : sidebarCollapsed ? 'w-16' : 'w-[248px]',
      )}
    >
      {/* Header: product mark and collapse toggle; the workspace switcher lives in the top bar */}
      <div className={cn('relative flex min-h-[52px] items-center gap-2 px-3 pt-3 pb-2', collapsed ? 'justify-center' : 'justify-between', mobile && 'pr-14')}>
        {/* The 64px rail cannot hold the mark beside the toggle, so the rail shows only the toggle. */}
        {!collapsed && (
          <>
            <AssistantMark />
            <span className="flex-1 text-[15px] font-bold text-ws-ink">assistant</span>
          </>
        )}
        {!mobile && (
          <button
            type="button"
            onClick={() => setSidebarCollapsed(!sidebarCollapsed)}
            className="grid size-8 place-items-center rounded-lg border-0 bg-transparent text-ws-ink-3 hover:bg-ws-paper/60 touch:size-12"
            aria-label={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            title={sidebarCollapsed ? 'Expand sidebar ([)' : 'Collapse sidebar ([)'}
          >
            <PanelLeft className="h-[18px] w-[18px]" />
          </button>
        )}
      </div>

      {/* Navigation: the middle of the rail scrolls; the header and the footer stay fixed. */}
      <nav aria-label="Pages" className="min-h-0 flex-1 space-y-0.5 overflow-y-auto px-2 pt-1 pb-4 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          {hasRequestsCapability && (
            <NavItem to="/workspace/requests" collapsed={collapsed} label={hasPendingRequests ? 'Approvals, pending items' : 'Approvals'}>
              <DesignIcon name="flag" size={18} className="shrink-0" />
              {/* TODO(design-data): the exact pending total needs an Engine count (#190); until then the pill counts the first page and shows "+" when there are more. */}
              {collapsed && hasPendingRequests && <span aria-hidden="true" className="absolute right-1.5 top-1.5 size-2 rounded-full bg-ws-amber-ink" />}
              {!collapsed && <span>Approvals</span>}
              {!collapsed && hasPendingRequests && (
                <span className="ml-auto grid h-[18px] min-w-[18px] place-items-center rounded-full bg-ws-amber-tint px-1.5 text-[11px] font-bold text-ws-amber-ink tabular-nums">
                  {waitingLabel(pendingRequestCount, pendingRequestsMore)}
                </span>
              )}
            </NavItem>
          )}

          {/* Insights are plain rows of the top group, straight after Approvals. */}
          {(insights.dashboards || insights.explore) && (
            <NavItem to="/workspace/insights" collapsed={collapsed} label="Insights">
              <BarChart3 className="h-4 w-4 shrink-0" />
              {!collapsed && 'Insights'}
            </NavItem>
          )}

          {headlessScreens.length > 0 && (
            <div className="space-y-0.5">
              {headlessScreens.map(renderScreen)}
            </div>
          )}

          {(dataModules.length > 0 || favorites.length > 0) && (hasRequestsCapability || showInsights || headlessScreens.length > 0) && <Separator className="my-2" />}

          {dataModules.length > 0 && (
            <div className="space-y-0.5">
              {isFlatNavigation ? dataModules.flatMap((module) => {
                const register = registerEntries.get(module.module)
                return [...pagesBesideRegister(sidebarDoctypes(module), register).map((doctype) => {
                  const label = doctypeLabel(doctype)
                  const PageIcon = doctypePageIcon(doctype.icon, label)
                  return (
                    <NavItem key={`${module.module}:${doctype.name}`} to={doctypeRoute(doctype)} collapsed={collapsed} label={label} onNavigate={() => recordDoctypeVisit({ name: doctype.name, label })}>
                      <NavGlyph icon={PageIcon} size={18} className="shrink-0" />
                      {!collapsed && <span className="min-w-0 flex-1 truncate">{label}</span>}
                    </NavItem>
                  )
                }), ...(register ? [<RegisterRow key={`${module.module}:register`} entry={register} Icon={registerEntryIcon(register)} collapsed={collapsed} />] : []), ...screensIn(module).map(renderScreen)]
              }) : dataModules.map((module) => {
                const pages = sidebarDoctypes(module)
                const moduleLabel = module.label?.trim() || humanizeIdentifier(module.module)
                const register = registerEntries.get(module.module)
                const pageItems = pagesBesideRegister(pages, register).map((doctype) => {
                  const label = doctypeLabel(doctype)
                  const PageIcon = doctypePageIcon(doctype.icon, label)
                  return (
                    <NavItem key={doctype.name} to={doctypeRoute(doctype)} collapsed={collapsed} label={label} onNavigate={() => recordDoctypeVisit({ name: doctype.name, label })}>
                      <NavGlyph icon={PageIcon} size={18} className="shrink-0" />
                      {!collapsed && <span className="min-w-0 flex-1 truncate">{label}</span>}
                    </NavItem>
                  )
                })
                // The register and the module's screens follow its record pages. Every module keeps its own header, even with one row, so it never reads as part of the group above; the collapsed rail shows only icons.
                const registerRow = register ? [<RegisterRow key={`${module.module}:register`} entry={register} Icon={registerEntryIcon(register)} collapsed={collapsed} />] : []
                const items = [...pageItems, ...registerRow, ...screensIn(module).map(renderScreen)]
                if (collapsed) {
                  return <Fragment key={module.module}>{items}</Fragment>
                }
                return (
                  <NavGroup key={module.module} groupId={`module:${module.module}`} label={moduleLabel}>
                    {items}
                  </NavGroup>
                )
              })}
            </div>
          )}

          {settingsDoctypes.length > 0 && (
            <NavGroup groupId="module-settings" label="Module settings" collapsed={collapsed}>
              {settingsDoctypes.map((doctype) => {
                const label = doctypeLabel(doctype)
                const PageIcon = doctypePageIcon(doctype.icon, label)
                return (
                  <NavItem key={doctype.name} to={doctypeRoute(doctype)} collapsed={collapsed} label={label} onNavigate={() => recordDoctypeVisit({ name: doctype.name, label })}>
                    <NavGlyph icon={PageIcon} size={18} className="shrink-0" />
                    {!collapsed && <span className="min-w-0 flex-1 truncate">{label}</span>}
                  </NavItem>
                )
              })}
            </NavGroup>
          )}

          {favorites.length > 0 && (
            <NavGroup groupId="favorites" label="Favorites" collapsed={collapsed}>
              {favorites.map((item) => (
                <NavItem key={item.name} to={`/workspace/${encodeURIComponent(item.name)}`} collapsed={collapsed} label={item.label} onNavigate={() => recordDoctypeVisit(item)}>
                  <Star className="h-4 w-4 shrink-0" />
                  {!collapsed && <span className="min-w-0 flex-1 truncate">{item.label}</span>}
                </NavItem>
              ))}
            </NavGroup>
          )}
          {isLoading && <NavSkeleton />}

      </nav>

      {isAdmin && (
        <div className="shrink-0 border-t border-ws-line p-2">
          <a
            href={sitePath('/workspace/admin/marketplace')}
            onClick={() => setSidebarOpen(false)}
            aria-label="Add modules"
            title="Add modules"
            className={cn('flex min-h-[34px] touch:min-h-12 items-center gap-2.5 rounded-lg px-2.5 text-sm font-medium text-ws-ink hover:bg-ws-paper/60 [&_svg]:text-ws-ink-3', collapsed && 'justify-center px-0')}
          >
            <SquarePlus className="size-[18px] shrink-0" />
            {!collapsed && 'Add modules'}
          </a>
        </div>
      )}

      <Separator />

      {mobile && (
        <>
          <Separator />
          <div className="space-y-1 p-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => setSidebarOpen(false)}
              className="h-11 touch:h-12 w-full justify-start gap-3 border-sidebar-border bg-sidebar text-sm font-medium"
              aria-label="Close navigation menu"
            >
              <PanelLeftClose className="h-4 w-4" />
              Close menu
            </Button>
          </div>
        </>
      )}
    </aside>
  )
}

function NavSkeleton() {
  return (
    <div className="space-y-2 p-4">
      <Skeleton className="h-5 w-24" />
      {[1, 2, 3].map((i) => (
        <Skeleton key={i} className="h-8 w-full" />
      ))}
    </div>
  )
}
