import { Badge } from '@/components/ui/badge'
import { Kbd } from '@/components/ui/kbd'
import { useEffect, type ButtonHTMLAttributes } from 'react'
import { Popover } from '@/components/ui/popover'
import { Link } from '@tanstack/react-router'
import { Check, ChevronDown, Keyboard, LogOut, UserCog } from 'lucide-react'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog'
import { useAuthStore } from '@/lib/auth-store'
import { useUIStore } from '@/lib/ui-store'
import { useTenantExperience } from '@/lib/tenant-experience'
import { cn } from '@/lib/utils'
import { isTypingTarget, KEYBOARD_SHORTCUTS } from './keyboard-shortcuts'
import { userDisplayName } from './initials'
import { Avatar } from '@/components/ui/avatar'
import { DIVIDER, MENU_ITEM } from './popover-classes'
import { SegmentedControl } from '@/components/ui/segmented'
import { IconButton } from '@/components/ui/icon-button'
import { useTopMenuOpen, type TopBarPlacement } from './top-menu-open'

/** Two letters from the first two words of a name, e.g. "Undakit Shop" -> "KS". */
function workspaceInitials(name: string) {
  return name.split(/\s+/).filter(Boolean).slice(0, 2).map((word) => word[0] ?? '').join('').toLocaleUpperCase()
}

function useWorkspaceName() {
  const experience = useTenantExperience()
  return experience.branding.app_name || 'Workspace'
}

/** The workspace name that opens the switcher. Popover adds its aria attributes. */
export function WorkspaceSwitcherButton(props: ButtonHTMLAttributes<HTMLButtonElement>) {
  const name = useWorkspaceName()
  return (
    <button
      type="button"
      aria-label={`Switch workspace, now ${name}`}
      className="group flex min-h-9 touch:min-h-12 max-w-[240px] min-w-0 items-center gap-1.5 overflow-hidden whitespace-nowrap rounded-lg px-2 text-left text-sm font-bold text-ws-ink hover:bg-ws-surface-2"
      {...props}
    >
      <span className="truncate">{name}</span>
      {/* The phone header shows the workspace name only. */}
      <ChevronDown className="h-4 w-4 shrink-0 text-ws-ink-3 transition-transform duration-150 group-aria-expanded:rotate-180 motion-reduce:transition-none @max-[760px]/app:hidden" />
    </button>
  )
}

/** The workspace switcher, one per top bar. The drawer's workspace row opens the phone one. */
export function WorkspaceMenu({ placement }: { placement: TopBarPlacement }) {
  const name = useWorkspaceName()
  const [open, setOpen] = useTopMenuOpen('workspace', placement)
  return (
    <Popover open={open} onOpenChange={setOpen} kind="menu" label="Workspaces" title={null} width={330} trigger={<WorkspaceSwitcherButton onClick={() => setOpen(!open)} />}>
      {/* TODO(design-data): other workspaces, the plan line ("Growth plan. 2 of 3 workspaces.") and "Add a workspace" need a workspace list from Cloud (#187) */}
      <button type="button" role="menuitemradio" aria-checked="true" onClick={() => setOpen(false)} className={cn(MENU_ITEM, 'min-h-[52px] bg-ws-surface-2')}>
        <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-ws-info-tint text-[13px] font-bold text-ws-ink" aria-hidden="true">{workspaceInitials(name)}</span>
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="truncate text-sm font-bold">{name}</span>
          <span className="truncate text-xs text-ws-ink-3">{window.location.host}</span>
        </span>
        <Check className="h-[18px] w-[18px] shrink-0 text-ws-accent" aria-hidden="true" />
      </button>
    </Popover>
  )
}

export function TopBarBreadcrumb({ module, page }: { module?: string; page: string }) {
  return (
    <nav aria-label="Breadcrumb" className="hidden min-w-0 items-center gap-1.5 whitespace-nowrap text-sm text-ws-ink-3 @min-[1024px]/app:flex">
      <span aria-hidden="true">/</span>
      {module && (
        <>
          <span className="truncate">{module}</span>
          <span aria-hidden="true">/</span>
        </>
      )}
      <span aria-current="page" className="truncate font-semibold text-ws-ink">{page}</span>
    </nav>
  )
}

export function KeyboardShortcutsButton() {
  const setShortcutsOpen = useUIStore((state) => state.setShortcutsOpen)
  return (
    <IconButton label="Keyboard shortcuts" title="Keyboard shortcuts (?)" icon={<Keyboard />} onClick={() => setShortcutsOpen(true)} className="hidden @min-[761px]/app:inline-flex" />
  )
}

/** Mounted once. The header "?" button, the account menu and a bare "?" key all open it. */
export function KeyboardShortcutsDialog() {
  const open = useUIStore((state) => state.shortcutsOpen)
  const setOpen = useUIStore((state) => state.setShortcutsOpen)
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== '?' || event.ctrlKey || event.metaKey || event.altKey) return
      if (isTypingTarget(event.target)) return
      event.preventDefault()
      setOpen(true)
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [setOpen])
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent className="max-w-[560px] sm:max-w-[560px]">
        <DialogTitle className="text-lg">Keyboard shortcuts</DialogTitle>
        <DialogDescription className="sr-only">Keys that work anywhere in Studio.</DialogDescription>
        <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 text-sm">
          {KEYBOARD_SHORTCUTS.map((shortcut) => (
            <div key={shortcut.keys} className="contents">
              <dt><Kbd keys={shortcut.keys} announce /></dt>
              <dd className="text-muted-foreground">{shortcut.action}</dd>
            </div>
          ))}
        </dl>
      </DialogContent>
    </Dialog>
  )
}

/** The avatar button that opens the account menu. Popover adds its aria attributes. */
export function AccountButton(props: ButtonHTMLAttributes<HTMLButtonElement>) {
  const { user } = useAuthStore()
  const name = user?.full_name || user?.name || 'Account'
  const role = user?.roles?.[0]
  const roleLabel = role ? role.charAt(0).toLocaleUpperCase() + role.slice(1) : ''
  const who = roleLabel ? `${name}, ${roleLabel}` : name
  return (
    <button
      type="button"
      aria-label={`Account menu, signed in as ${who}`}
      title={who}
      className="grid size-8 touch:size-11 shrink-0 place-items-center rounded-full"
      {...props}
    >
      {/* The circle stays 32 px; on touch the button around it is the 44 px hit area. */}
      <Avatar name={userDisplayName(user)} self />
    </button>
  )
}

const THEME_OPTIONS = [
  { value: 'light', label: 'Light' },
  { value: 'dark', label: 'Dark' },
  { value: 'system', label: 'System' },
] as const

const DENSITY_OPTIONS = [
  { value: 'comfortable', label: 'Roomy' },
  { value: 'compact', label: 'Compact' },
] as const

/** The account avatar and its menu, one per top bar. */
export function AccountMenu({ placement }: { placement: TopBarPlacement }) {
  const { user, logout } = useAuthStore()
  const [open, setOpen] = useTopMenuOpen('account', placement)
  const themePreference = useUIStore((state) => state.themePreference)
  const setThemePreference = useUIStore((state) => state.setThemePreference)
  const density = useUIStore((state) => state.density)
  const setDensity = useUIStore((state) => state.setDensity)
  const setShortcutsOpen = useUIStore((state) => state.setShortcutsOpen)

  const name = user?.full_name || user?.name || 'Account'
  const role = user?.roles?.[0]
  const roleLabel = role ? role.charAt(0).toLocaleUpperCase() + role.slice(1) : ''
  const close = () => setOpen(false)

  return (
    <Popover open={open} onOpenChange={setOpen} kind="menu" label="Account" title={null} width={320} trigger={<AccountButton onClick={() => setOpen(!open)} />}>
      <div className="flex items-center gap-3 px-2.5 pt-2 pb-3">
        <Avatar name={userDisplayName(user)} size={40} self />
        <span className="flex min-w-0 flex-1 flex-col gap-0.5">
          <span className="truncate text-sm font-bold">{name}</span>
          {user?.email && <span className="truncate text-xs text-ws-ink-3">{user.email}</span>}
        </span>
        {roleLabel && <Badge tone="info" dot={false} className="shrink-0">{roleLabel}</Badge>}
      </div>
      <div className={cn(DIVIDER, 'mt-0 mb-2')} />
      <div className="grid grid-cols-[72px_1fr] items-center gap-x-2.5 gap-y-2 px-2.5 pt-0.5 pb-2.5 text-[13px]">
        <span className="font-semibold text-ws-ink-3">Theme</span>
        <SegmentedControl label="Theme" options={THEME_OPTIONS} value={themePreference} onChange={setThemePreference} fullWidth />
        {/* TODO(design-data): "Language" (English/Kiswahili) needs translations (#186) */}
        <span className="font-semibold text-ws-ink-3">Rows</span>
        <SegmentedControl label="Row density" options={DENSITY_OPTIONS} value={density} onChange={setDensity} fullWidth />
      </div>
      {/* TODO(design-data): the note "saved to your account" appears only once preferences are stored on the account (#206) */}
      <div className={DIVIDER} />
      <Link to="/workspace/settings" role="menuitem" onClick={close} className={MENU_ITEM}>
        <UserCog className="h-[18px] w-[18px] shrink-0" aria-hidden="true" />
        Your profile and settings
      </Link>
      <button type="button" role="menuitem" onClick={() => { close(); setShortcutsOpen(true) }} className={MENU_ITEM}>
        <Keyboard className="h-[18px] w-[18px] shrink-0" aria-hidden="true" />
        <span className="flex-1">Keyboard shortcuts</span>
        <Kbd keys="?" />
      </button>
      {/* TODO(design-data): "Help and support" (WhatsApp, Mon to Sat) needs a support channel in config (#189) */}
      <div className={DIVIDER} />
      <button type="button" role="menuitem" onClick={() => { close(); void logout() }} className={cn(MENU_ITEM, 'text-ws-red')}>
        <LogOut className="h-[18px] w-[18px] shrink-0" aria-hidden="true" />
        Sign out
      </button>
    </Popover>
  )
}
