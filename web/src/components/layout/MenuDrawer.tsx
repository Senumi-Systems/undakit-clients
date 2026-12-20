import type { ReactNode } from 'react'
import { Link } from '@tanstack/react-router'
import { BarChart3, ChevronDown, ChevronRight, MonitorPlay, Search, Settings, Sparkles, SquarePlus, Star, X } from 'lucide-react'
import type { ModuleGroup } from '@/types/api'
import type { PageManifestListEntry } from '@/lib/api/page-manifests'
import { useAuthStore } from '@/lib/auth-store'
import { recordDoctypeVisit } from '@/lib/recent-doctypes'
import { sitePath } from '@/lib/basepath'
import { useTenantExperience } from '@/lib/tenant-experience'
import { useUIStore } from '@/lib/ui-store'
import { useAskAssistantStore } from '@/lib/ask-assistant-store'
import { cn } from '@/lib/utils'
import { DesignIcon } from '@/components/ui/design-icon'
import { Avatar } from '@/components/ui/avatar'
import { userDisplayName } from './initials'
import { NavGlyph } from './NavGlyph'
import { doctypePageIcon, humanizeIdentifier, openWorkspaceNavigator, pagesBesideRegister, registerEntryIcon, screenDisplayLabel, sidebarDoctypes } from './module-navigation'
import { doctypeLabel, doctypeRoute, routeIsActive, useSidebarModel } from './sidebar-model'
import { DIVIDER, MENU_ITEM } from './popover-classes'
import { IconButton } from '@/components/ui/icon-button'
import { Drawer } from '@/components/ui/drawer'

// Routes come from the Engine's navigation config, which the router cannot type statically.
type DrawerTo = '/workspace'

function DrawerLink({ to, label, icon, pathname, onNavigate }: { to: string; label: string; icon: ReactNode; pathname: string; onNavigate?: () => void }) {
  const active = routeIsActive(pathname, to)
  return (
    <Link
      to={to as DrawerTo}
      // Link marks prefix matches itself; Home is current only on its own route.
      activeOptions={to === '/workspace' ? { exact: true } : undefined}
      aria-current={active ? 'page' : undefined}
      onClick={onNavigate}
      className={cn(MENU_ITEM, 'min-h-12 text-[15px]', active && 'bg-ws-surface-2 font-bold')}
    >
      {icon}
      <span className="min-w-0 flex-1 truncate">{label}</span>
    </Link>
  )
}

/** One block per module group. Groups are always open in the drawer; the sidebar's toggles do not apply. */
function DrawerGroup({ label, children }: { label?: string; children: ReactNode }) {
  return (
    <div className="mt-2.5 flex flex-col">
      {label && <div className="mx-2.5 mb-1 text-xs font-semibold text-ws-ink-3">{label}</div>}
      {children}
    </div>
  )
}

interface MenuDrawerProps {
  modulesOverride?: ModuleGroup[]
}

export function MenuDrawer({ modulesOverride }: MenuDrawerProps) {
  const model = useSidebarModel({ modulesOverride })
  const { pathname, isFlatNavigation } = model
  const screenLink = (screen: PageManifestListEntry) => (
    <DrawerLink
      key={screen.name}
      to={`/workspace${screen.route}`}
      label={screenDisplayLabel(screen.label, screen.name, screen.route)}
      icon={<MonitorPlay className="h-[18px] w-[18px] shrink-0" aria-hidden="true" />}
      pathname={pathname}
      onNavigate={close}
    />
  )
  const experience = useTenantExperience()
  const setSidebarOpen = useUIStore((state) => state.setSidebarOpen)
  const setTopMenu = useUIStore((state) => state.setTopMenu)
  const openAskAssistant = useAskAssistantStore((state) => state.openAskAssistant)
  const name = experience.branding.app_name || 'Workspace'
  const close = () => setSidebarOpen(false)

  return (
    <>
      <div className="flex items-center gap-2 border-b border-ws-line py-2 pr-2 pl-3">
        <button
          type="button"
          onClick={() => { close(); setTopMenu('workspace') }}
          aria-haspopup="menu"
          className={cn(MENU_ITEM, 'flex-1 text-[15px] font-bold')}
        >
          <span className="min-w-0 truncate">{name}</span>
          <ChevronDown className="h-4 w-4 shrink-0 text-ws-ink-3" aria-hidden="true" />
        </button>
        <IconButton label="Close menu" tone="strong" icon={<X />} onClick={close} />
      </div>

      <div className="px-3 pt-2.5 pb-1">
        <button
          type="button"
          onClick={() => { close(); openWorkspaceNavigator() }}
          className="flex min-h-11 w-full items-center gap-2 rounded-[10px] border border-ws-line-2 bg-ws-surface px-3 text-[15px] text-ws-ink-3"
        >
          <Search className="h-4 w-4 shrink-0" aria-hidden="true" />
          Search pages and records
        </button>
        <button
          type="button"
          onClick={() => { close(); openAskAssistant({ pathname }) }}
          className="mt-1.5 flex min-h-11 w-full items-center gap-2 rounded-[10px] px-3 text-[15px] font-semibold text-ws-ink hover:bg-ws-surface-2"
        >
          <Sparkles className="h-4 w-4 shrink-0 text-ws-accent" aria-hidden="true" />
          Ask Assistant
        </button>
      </div>

      <div className="flex min-h-0 flex-1 flex-col px-2 pb-3">
        <DrawerGroup>
          {model.hasRequestsCapability && (
            // TODO(design-data): the Approvals count pill needs the pending total (#190)
            <DrawerLink to="/workspace/requests" label="Approvals" icon={<DesignIcon name="flag" size={18} className="shrink-0" />} pathname={pathname} onNavigate={close} />
          )}
          {/* Insights are plain rows of the top group, straight after Approvals, as in the sidebar. */}
          {(model.insights.dashboards || model.insights.explore) && <DrawerLink to="/workspace/insights" label="Insights" icon={<BarChart3 className="h-[18px] w-[18px] shrink-0" aria-hidden="true" />} pathname={pathname} onNavigate={close} />}
        </DrawerGroup>

        {model.headlessScreens.length > 0 && (
          // Screens whose module has no group are listed without a heading, as in the sidebar.
          <DrawerGroup>{model.headlessScreens.map(screenLink)}</DrawerGroup>
        )}

        {model.dataModules.map((module) => {
          const moduleLabel = module.label?.trim() || humanizeIdentifier(module.module)
          const register = model.registerEntries.get(module.module)
          // A record type whose label matches the register is hidden; the register row stands for it.
          const pages = pagesBesideRegister(sidebarDoctypes(module), register)
          const groupLabel = isFlatNavigation ? 'Data' : moduleLabel
          const RegisterIcon = register ? registerEntryIcon(register) : null
          return (
            <DrawerGroup key={module.module} label={groupLabel}>
              {pages.map((doctype) => {
                const label = doctypeLabel(doctype)
                const PageIcon = doctypePageIcon(doctype.icon, label)
                return (
                  <DrawerLink
                    key={doctype.name}
                    to={doctypeRoute(doctype)}
                    label={label}
                    icon={<NavGlyph icon={PageIcon} size={18} className="shrink-0" />}
                    pathname={pathname}
                    onNavigate={() => { close(); recordDoctypeVisit({ name: doctype.name, label }) }}
                  />
                )
              })}
              {register && RegisterIcon && <DrawerLink to={register.route} label={register.label} icon={<NavGlyph icon={RegisterIcon} size={18} className="shrink-0" />} pathname={pathname} onNavigate={close} />}
              {model.screensIn(module).map(screenLink)}
            </DrawerGroup>
          )
        })}

        {model.settingsDoctypes.length > 0 && (
          <DrawerGroup label="Module settings">
            {model.settingsDoctypes.map((doctype) => {
              const label = doctypeLabel(doctype)
              const PageIcon = doctypePageIcon(doctype.icon, label)
              return (
                <DrawerLink key={doctype.name} to={doctypeRoute(doctype)} label={label} icon={<NavGlyph icon={PageIcon} size={18} className="shrink-0" />} pathname={pathname} onNavigate={() => { close(); recordDoctypeVisit({ name: doctype.name, label }) }} />
              )
            })}
          </DrawerGroup>
        )}

        {model.favorites.length > 0 && (
          <DrawerGroup label="Favorites">
            {model.favorites.map((item) => (
              <DrawerLink key={item.name} to={`/workspace/${encodeURIComponent(item.name)}`} label={item.label} icon={<Star className="h-[18px] w-[18px] shrink-0" aria-hidden="true" />} pathname={pathname} onNavigate={() => { close(); recordDoctypeVisit(item) }} />
            ))}
          </DrawerGroup>
        )}

        {model.isAdmin && (
          <div className={cn(DIVIDER, 'my-3 mx-1')} />
        )}
        {model.isAdmin && (
          <>
            <DrawerLink to="/workspace/settings" label="Settings" icon={<Settings className="h-[18px] w-[18px] shrink-0" aria-hidden="true" />} pathname={pathname} onNavigate={close} />
            <a href={sitePath('/workspace/admin/marketplace')} onClick={close} className={cn(MENU_ITEM, 'min-h-12 text-[15px]')}>
              <SquarePlus className="h-[18px] w-[18px] shrink-0" aria-hidden="true" />
              <span className="min-w-0 flex-1 truncate">Add modules</span>
            </a>
          </>
        )}
      </div>
    </>
  )
}

/** The phone menu: the library Drawer around the menu, open while the UI store says so. */
export function MenuDrawerPanel({ modulesOverride }: MenuDrawerProps) {
  const open = useUIStore((state) => state.sidebarOpen)
  const setSidebarOpen = useUIStore((state) => state.setSidebarOpen)
  return (
    <Drawer open={open} onClose={() => setSidebarOpen(false)} kind="nav" side="left" label="Menu" footer={<MenuAccountRow />}>
      <MenuDrawer modulesOverride={modulesOverride} />
    </Drawer>
  )
}

/** The account row docked at the foot of the menu drawer. */
export function MenuAccountRow() {
  const { user } = useAuthStore()
  const setSidebarOpen = useUIStore((state) => state.setSidebarOpen)
  const setTopMenu = useUIStore((state) => state.setTopMenu)
  const role = user?.roles?.[0]
  const roleLabel = role ? role.charAt(0).toLocaleUpperCase() + role.slice(1) : ''
  return (
      <button
        type="button"
        onClick={() => { setSidebarOpen(false); setTopMenu('account') }}
        aria-haspopup="menu"
        className="-mx-5 -my-3 flex min-h-16 w-[calc(100%+40px)] items-center gap-3 bg-ws-surface-2 px-5 text-left"
      >
        <Avatar name={userDisplayName(user)} self />
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="truncate text-sm font-bold">{user?.full_name || user?.name || 'Account'}</span>
          <span className="truncate text-xs text-ws-ink-3">{roleLabel ? `${roleLabel}. Theme and sign out` : 'Theme and sign out'}</span>
        </span>
        <ChevronRight className="h-4 w-4 shrink-0 text-ws-ink-3" aria-hidden="true" />
      </button>
  )
}
