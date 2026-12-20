import { create } from 'zustand'
import { getSitePrefix } from './basepath'
import type { FilterState } from './list-filters'

type Theme = 'light' | 'dark'
type ThemePreference = Theme | 'system'
type Density = 'comfortable' | 'compact'
type ShellMode = 'simple' | 'advanced'
/** The one top-bar popover open at a time; null when none is. */
type TopMenu = 'workspace' | 'account' | 'notifications' | null
/** A record list's column choice: hidden columns, and the full column order when the user has moved any. */
export interface ColumnState {
  hidden: string[]
  order: string[]
}

interface UIState {
  /** Resolved theme the page is drawn in. Follows the system while the preference is 'system'. */
  theme: Theme
  themePreference: ThemePreference
  density: Density
  sidebarOpen: boolean
  sidebarCollapsed: boolean
  /** Sidebar group open state by group id; a missing id uses the group's default. */
  moduleGroupOpen: Record<string, boolean>
  shellMode: ShellMode
  activeModule: string | null
  /** Route param of the last record type the user opened; the phone bar's first slot uses it off record pages. */
  lastRecordDoctype: string | null
  configVersion: number
  topMenu: TopMenu
  /** Left edge in px of the switcher button when its menu opened; the menu lines up under it. */
  shortcutsOpen: boolean
  /** Filter builder rules of each record list, by DocType, for the session. */
  filterStates: Record<string, FilterState>
  /** Server sort of each record list, by DocType, in the list API's `field ASC|DESC` form; empty keeps the default order. */
  sortStates: Record<string, string>
  /** Column chooser state of each record list, by DocType; remembered on this device. */
  columnStates: Record<string, ColumnState>
  /** Records the open list of each DocType matches for its filters and search, as the list last drew it; absent when no list is open. */
  listMatches: Record<string, number>

  toggleTheme: () => void
  setTheme: (theme: Theme) => void
  setThemePreference: (preference: ThemePreference) => void
  setDensity: (density: Density) => void
  toggleSidebar: () => void
  setSidebarOpen: (open: boolean) => void
  setSidebarCollapsed: (collapsed: boolean) => void
  setModuleGroupOpen: (id: string, open: boolean) => void
  setShellMode: (mode: ShellMode) => void
  setActiveModule: (module: string | null) => void
  setLastRecordDoctype: (doctype: string) => void
  setConfigVersion: (version: number) => void
  setTopMenu: (menu: TopMenu) => void
  setShortcutsOpen: (open: boolean) => void
  setFilterState: (doctype: string, state: FilterState) => void
  setColumnState: (doctype: string, state: ColumnState) => void
  setSortState: (doctype: string, orderBy: string) => void
  /** Sets the match count of an open list, or clears it (undefined) when the list closes. */
  setListMatches: (doctype: string, count: number | undefined) => void
}

// Column choices are per site, like the module groups: the same DocType can differ between workspaces.
function columnStatesKey(): string {
  const site = getSitePrefix().replace(/^\/s\//, '') || window.location.host
  return `undakit-list-columns:${site}`
}

function isColumnState(value: unknown): value is ColumnState {
  return typeof value === 'object' && value !== null && 'hidden' in value && 'order' in value &&
    Array.isArray(value.hidden) && Array.isArray(value.order)
}

function getStoredColumnStates(): Record<string, ColumnState> {
  if (typeof window === 'undefined') return {}
  try {
    const parsed: unknown = JSON.parse(window.localStorage.getItem(columnStatesKey()) ?? '{}')
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      return Object.fromEntries(Object.entries(parsed).filter((entry): entry is [string, ColumnState] => isColumnState(entry[1])))
    }
  } catch {
    // Column choices are a preference; blocked storage keeps every column shown.
  }
  return {}
}

function persistColumnStates(states: Record<string, ColumnState>) {
  try {
    window.localStorage.setItem(columnStatesKey(), JSON.stringify(states))
  } catch {
    // The choice stays for this session when storage is unavailable.
  }
}

function readStored(key: string): string | null {
  try {
    return window.localStorage.getItem(key)
  } catch {
    // Preferences are optional; blocked storage falls back to the defaults.
    return null
  }
}

function getStoredThemePreference(): ThemePreference {
  if (typeof window === 'undefined') return 'system'
  const stored = readStored('undakit-theme')
  return stored === 'light' || stored === 'dark' || stored === 'system' ? stored : 'system'
}

function getStoredDensity(): Density {
  if (typeof window === 'undefined') return 'comfortable'
  return readStored('undakit-density') === 'compact' ? 'compact' : 'comfortable'
}

function systemPrefersDark(): boolean {
  try {
    return window.matchMedia('(prefers-color-scheme: dark)').matches
  } catch {
    return false
  }
}

function resolveTheme(preference: ThemePreference): Theme {
  if (preference === 'system') return systemPrefersDark() ? 'dark' : 'light'
  return preference
}

// Open state is per site: each /s/:site workspace keeps its own groups. Host-based sites key by host.
function moduleGroupsKey(): string {
  const site = getSitePrefix().replace(/^\/s\//, '') || window.location.host
  return `undakit-module-groups:${site}`
}

function getStoredModuleGroups(): Record<string, boolean> {
  if (typeof window === 'undefined') return {}
  try {
    const parsed: unknown = JSON.parse(window.localStorage.getItem(moduleGroupsKey()) ?? '{}')
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      return Object.fromEntries(Object.entries(parsed).filter((entry): entry is [string, boolean] => typeof entry[1] === 'boolean'))
    }
  } catch {
    // Group state is a preference; blocked storage keeps the group defaults.
  }
  return {}
}

function persistModuleGroups(groups: Record<string, boolean>) {
  try {
    window.localStorage.setItem(moduleGroupsKey(), JSON.stringify(groups))
  } catch {
    // The groups stay as the user left them for this session.
  }
}

function persistPreference(key: string, value: string) {
  try {
    window.localStorage.setItem(key, value)
  } catch {
    // Keep the current session's choice even when persistence is unavailable.
  }
}

function applyThemeClass(theme: Theme) {
  if (typeof document === 'undefined') return
  document.documentElement.classList.toggle('dark', theme === 'dark')
}

function applyDensity(density: Density) {
  if (typeof document === 'undefined') return
  try {
    document.documentElement.dataset.density = density
  } catch {
    // Density is cosmetic; a document without a dataset keeps the default rows.
  }
}

export const useUIStore = create<UIState>((set, get) => ({
  theme: resolveTheme(getStoredThemePreference()),
  themePreference: getStoredThemePreference(),
  density: getStoredDensity(),
  sidebarOpen: false,
  sidebarCollapsed: false,
  moduleGroupOpen: getStoredModuleGroups(),
  shellMode: 'simple',
  activeModule: null,
  lastRecordDoctype: null,
  configVersion: 0,
  topMenu: null,
  shortcutsOpen: false,
  filterStates: {},
  sortStates: {},
  columnStates: getStoredColumnStates(),
  listMatches: {},

  toggleTheme: () => {
    get().setThemePreference(get().theme === 'light' ? 'dark' : 'light')
  },

  setTheme: (theme) => get().setThemePreference(theme),

  setThemePreference: (preference) => {
    persistPreference('undakit-theme', preference)
    const theme = resolveTheme(preference)
    applyThemeClass(theme)
    set({ themePreference: preference, theme })
  },

  setDensity: (density) => {
    persistPreference('undakit-density', density)
    applyDensity(density)
    set({ density })
  },

  toggleSidebar: () => set((s) => ({ sidebarOpen: !s.sidebarOpen })),
  setSidebarOpen: (open) => set({ sidebarOpen: open }),
  setSidebarCollapsed: (collapsed) => set({ sidebarCollapsed: collapsed }),
  setModuleGroupOpen: (id, open) => {
    const moduleGroupOpen = { ...get().moduleGroupOpen, [id]: open }
    persistModuleGroups(moduleGroupOpen)
    set({ moduleGroupOpen })
  },
  setShellMode: (mode) => set({ shellMode: mode }),
  setActiveModule: (module) => set({ activeModule: module }),
  setLastRecordDoctype: (doctype) => set({ lastRecordDoctype: doctype }),
  setConfigVersion: (version) => set({ configVersion: version }),
  setTopMenu: (menu) => set({ topMenu: menu }),
  setShortcutsOpen: (open) => set({ shortcutsOpen: open }),
  setFilterState: (doctype, state) => set((s) => ({ filterStates: { ...s.filterStates, [doctype]: state } })),
  setListMatches: (doctype, count) => set((s) => {
    const listMatches = { ...s.listMatches }
    if (count === undefined) delete listMatches[doctype]
    else listMatches[doctype] = count
    return { listMatches }
  }),
  setSortState: (doctype, orderBy) => set((s) => ({ sortStates: { ...s.sortStates, [doctype]: orderBy } })),
  setColumnState: (doctype, state) => {
    const columnStates = { ...get().columnStates, [doctype]: state }
    persistColumnStates(columnStates)
    set({ columnStates })
  },
}))

// Follow the operating system while the preference is 'system'. Browsers without the listener keep the value read at load.
if (typeof window !== 'undefined') {
  try {
    window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => {
      const { themePreference } = useUIStore.getState()
      if (themePreference !== 'system') return
      const theme = resolveTheme('system')
      applyThemeClass(theme)
      useUIStore.setState({ theme })
    })
  } catch {
    // No matchMedia listener: the theme still resolves correctly at load.
  }
}

// Apply initial theme and density.
if (typeof document !== 'undefined') {
  applyThemeClass(useUIStore.getState().theme)
  applyDensity(useUIStore.getState().density)
}
