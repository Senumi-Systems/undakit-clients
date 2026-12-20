import { useState, type ReactNode } from 'react'
import { Link, useNavigate, useRouterState } from '@tanstack/react-router'
import { useQuery } from '@tanstack/react-query'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { fetchNavigation, navigationQueryKey } from '@/lib/api/system'
import { IconButton } from '@/components/ui/icon-button'
import { usePhoneLayout } from '@/lib/phone-view'
import { cn } from '@/lib/utils'
import { SettingsHeaderActionsProvider } from './PageFrame'
import {
  currentSettingsSection,
  groupSettingsSections,
  isSettingsTabPath,
  settingsSections,
  visibleSettingsSections,
  type SettingsSection,
} from './settings-sections'

const SETTINGS_ROOT = '/workspace/settings'
const DESKTOP_LINK = 'flex min-h-9 shrink-0 items-center justify-between gap-3 whitespace-nowrap rounded-lg px-2.5 text-sm text-ws-ink-2 hover:bg-ws-paper/60 hover:text-ws-ink aria-[current=page]:bg-ws-paper aria-[current=page]:font-semibold aria-[current=page]:text-ws-ink touch:min-h-11'
const PHONE_LINK = 'flex min-h-12 items-center justify-between gap-3 border-t border-ws-line px-4 text-[15px] text-ws-ink first:border-t-0'
const OPENS = 'text-xs text-ws-ink-3'

/**
 * The settings list: grouped on the left at desktop width, and on a phone the first screen at /workspace/settings.
 * Each entry is a link with aria-current on the open page. External sections open in a new tab.
 */
export function SettingsTabs() {
  const pathname = useRouterState({ select: (state) => state.location.pathname })
  const phone = usePhoneLayout()
  const navigation = useQuery({ queryKey: navigationQueryKey(), queryFn: fetchNavigation, staleTime: 5 * 60_000 })
  const capabilities = navigation.data?.admin_capabilities ?? []
  const availableSections = visibleSettingsSections(capabilities)
  const currentRouteSection = currentSettingsSection(pathname)
  // A directly opened settings route should keep truthful context in the
  // list even if it is omitted from the capability-driven menu.
  const sections = currentRouteSection && !availableSections.some((section) => section.name === currentRouteSection.name)
    ? [...availableSections, currentRouteSection]
    : availableSections
  const groups = groupSettingsSections(sections)

  if (!isSettingsTabPath(pathname)) return null
  if (!navigation.isLoading && sections.length === 1) return null

  const linkClass = phone ? PHONE_LINK : DESKTOP_LINK
  // On a phone the list's first screen is /workspace/settings, so General opens its page with ?section=general.
  const renderSection = (section: SettingsSection) => {
    if (section.external) {
      return (
        <a key={section.name} href={section.to} target="_blank" rel="noopener noreferrer" className={linkClass}>
          <span>{section.label}</span>
          <span className={OPENS}>Opens</span>
        </a>
      )
    }
    return (
      <Link
        key={section.name}
        to={section.to as any}
        search={(phone && section.name === 'overview' ? { section: 'general' } : undefined) as never}
        aria-current={section.name === currentRouteSection?.name ? 'page' : undefined}
        className={linkClass}
      >
        <span>{section.label}</span>
        {phone && <ChevronRight aria-hidden="true" className="size-4 shrink-0 text-ws-ink-3" />}
      </Link>
    )
  }

  if (phone) {
    return (
      <nav aria-label="Settings" className="flex min-w-0 flex-col gap-5 px-4 pt-6 pb-8">
        <h2 className="m-0 text-[17px] font-bold text-ws-ink">Settings</h2>
        {groups.map((group) => (
          <div key={group.label} className="flex flex-col gap-2">
            <p className="m-0 px-1 text-xs font-semibold text-ws-ink-3">{group.label}</p>
            <div className="overflow-hidden rounded-xl border border-ws-line bg-ws-paper">
              {group.sections.map(renderSection)}
            </div>
          </div>
        ))}
      </nav>
    )
  }

  return (
    <nav aria-label="Settings" className="flex w-60 shrink-0 flex-col gap-5 self-stretch rounded-l-2xl border-r border-ws-line bg-ws-surface-2 px-3 py-5">
      {groups.map((group) => (
        <div key={group.label} className="flex flex-col gap-0.5">
          <p className="m-0 px-2.5 pb-1 text-xs font-semibold text-ws-ink-3">{group.label}</p>
          {group.sections.map(renderSection)}
        </div>
      ))}
    </nav>
  )
}

/**
 * Wraps a settings page. Desktop: the list beside one panel, with the section's label and description on top.
 * Phone: the list is the first screen at /workspace/settings (General opens with ?section=general), and every
 * other section opens full width under a back button.
 */
export function SettingsShell({ children }: { children: ReactNode }) {
  const pathname = useRouterState({ select: (state) => state.location.pathname })
  const search = useRouterState({ select: (state) => state.location.search as { section?: unknown } })
  const phone = usePhoneLayout()
  const section = currentSettingsSection(pathname)
  // The header's actions slot: a page's PageHeader portals its actions here (see PageFrame.tsx).
  const [actionsSlot, setActionsSlot] = useState<HTMLElement | null>(null)
  if (phone && pathname === SETTINGS_ROOT && search.section !== 'general') return <SettingsTabs />

  return (
    <div className={cn('min-w-0', phone ? 'pt-2' : 'px-[clamp(20px,3vw,40px)] pt-8 pb-8')}>
      <div className={cn('flex min-w-0', phone ? 'flex-col' : 'min-h-[calc(100dvh-10rem)] rounded-2xl border border-ws-line bg-ws-paper')}>
        {!phone && <SettingsTabs />}
        <SettingsHeaderActionsProvider value={actionsSlot}>
          <section className={cn('undakit-settings-tab-panel @container/settings flex min-w-0 flex-1 flex-col', phone ? 'px-4 pb-8' : 'p-6')} aria-label="Settings content">
            <SettingsSectionHeader phone={phone} section={section} actionsRef={setActionsSlot} />
            {children}
          </section>
        </SettingsHeaderActionsProvider>
      </div>
    </div>
  )
}

function SettingsSectionHeader({ phone, section, actionsRef }: Readonly<{ phone: boolean; section: SettingsSection | undefined; actionsRef: (element: HTMLElement | null) => void }>) {
  const navigate = useNavigate()
  if (!section) return null
  return (
    <header className={cn('flex flex-wrap items-start justify-between gap-x-4 gap-y-3', phone ? 'pb-4' : 'mb-4')}>
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        {phone && (
          <div className="-ml-2 mb-1">
            <IconButton
              label="All settings"
              icon={<ChevronLeft aria-hidden="true" />}
              iconSize={20}
              onClick={() => navigate({ to: '/workspace/settings' })}
            />
          </div>
        )}
        <h2 className="m-0 text-[17px] font-bold text-ws-ink">{section.label}</h2>
        {section.description && <p className="m-0 text-[13px] text-ws-ink-3">{section.description}</p>}
      </div>
      <div ref={actionsRef} className="undakit-settings-header-actions flex max-w-full flex-wrap items-center justify-end gap-2" />
    </header>
  )
}
