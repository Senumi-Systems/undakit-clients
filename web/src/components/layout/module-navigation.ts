import type { ModuleGroup, ViewNavItem } from '@/types/api'
import type { PageManifestListEntry } from '@/lib/api/page-manifests'
import type { DocType } from '@/types/undakit'
import type { DesignIconName } from '@/components/ui/design-icons'
import {
  BadgeCheck, BookOpen, Boxes, Briefcase, Building2, Calculator,
  ClipboardCheck, Coins, Factory, FileText, Folder, GraduationCap, HandCoins, HardHat, Heart, HeartHandshake, Hotel,
  Landmark, Megaphone, PiggyBank, Scale, Settings, ShoppingCart, Stethoscope, Store, Truck,
  Utensils, Wallet, Warehouse, Wrench, type LucideIcon,
} from 'lucide-react'

/** A row icon: a design icon by name, or a lucide component where the design has no equivalent. */
export type NavIcon = LucideIcon | DesignIconName

const MODULE_ICONS: Record<string, NavIcon> = {
  boxes: Boxes,
  package: 'box',
  'shopping-cart': 'cart',
  truck: Truck,
  wallet: Wallet,
  users: 'users',
  briefcase: Briefcase,
  landmark: Landmark,
  'heart-handshake': HeartHandshake,
  'badge-check': BadgeCheck,
  cart: 'cart',
  box: 'box',
  coins: Coins,
  folder: Folder,
  heart: Heart,
  doc: 'doc',
  chart: 'chart',
  gear: Settings,
  book: BookOpen,
  // Icon names the design uses, kebab-case as the Engine sends them.
  receipt: 'receipt',
  'arrow-left-right': 'move',
  move: 'move',
  flag: 'flag',
  user: 'user',
  plus: 'plus',
  'file-text': 'doc',
  file: 'doc',
  calendar: 'cal',
  'chart-bar': 'chart',
}

const MODULE_LABELS: Record<string, string> = {
  // Keep the navigation vocabulary short and familiar. These are display
  // groups only; the Engine module names and package identities stay intact.
  agriculture: 'Farm',
  'agriculture and farm operations': 'Farm',
  airtime: 'Airtime',
  budgeting: 'Finance',
  'budgeting and management reporting': 'Finance',
  'cake accounts': 'Finance',
  'retail pos finance': 'Finance',
  'expense and reimbursement': 'Finance',
  expense: 'Finance',
  'payroll inputs and compliance': 'People',
  payroll: 'People',
  'human resources and employee lifecycle': 'People',
  'human resources': 'People',
  'hr': 'People',
  recruitment: 'People',
  'recruitment and applicant tracking': 'People',
  'small business': 'Business',
  'small business operations': 'Business',
  'retail pos': 'POS',
  'retail pos and store operations': 'POS',
  'inventory and warehouse': 'Inventory',
  inventory: 'Inventory',
  'pharmacy and medical inventory': 'Inventory',
  'e-commerce and order fulfillment': 'Sales',
  ecommerce: 'Sales',
  'e-commerce': 'Sales',
  sales: 'Sales',
  crm: 'Sales',
  'customer success': 'Customers',
  'customer success and renewals': 'Customers',
  'customer helpdesk': 'Support',
  'help desk': 'Support',
  'professional services and timesheets': 'Projects',
  'professional services': 'Projects',
  'construction and site projects': 'Projects',
  'project delivery': 'Projects',
  projects: 'Projects',
  'property and rental management': 'Property',
  'property management': 'Property',
  'restaurant and food service': 'Restaurant',
  restaurant: 'Restaurant',
  'hotel and guest operations': 'Hotel',
  hotel: 'Hotel',
  'fleet and transport': 'Transport',
  fleet: 'Transport',
  'logistics and last-mile delivery': 'Transport',
  logistics: 'Transport',
  'purchasing and supplier management': 'Purchasing',
  procurement: 'Purchasing',
  purchasing: 'Purchasing',
  'membership and association management': 'Members',
  membership: 'Members',
  'microfinance and sacco': 'Finance',
  sacco: 'Finance',
  'ngo and grant management': 'Programs',
  ngo: 'Programs',
  'school administration': 'School',
  school: 'School',
  'subscription and recurring services': 'Subscriptions',
  subscriptions: 'Subscriptions',
  tasks: 'Tasks',
  'internal requests and approvals': 'Requests',
  'internal requests': 'Requests',
  'document and knowledge management': 'Documents',
  documents: 'Documents',
  'events and ticketing': 'Events',
  events: 'Events',
  'quality management': 'Quality',
  quality: 'Quality',
  'maintenance and asset service': 'Maintenance',
  maintenance: 'Maintenance',
  'clinic and practice management': 'Clinic',
  clinic: 'Clinic',
  'pharmacy': 'Pharmacy',
  'manufacturing': 'Production',
  'field service': 'Fieldwork',
  fieldwork: 'Fieldwork',
  'marketing campaigns': 'Marketing',
  marketing: 'Marketing',
  'learning': 'Learning',
  'website': 'Website',
  'contracts': 'Contracts',
  'invoicing': 'Invoicing',
  'kiosk': 'Kiosk',
  integrations: 'Connections',
}

/** Turn generated PascalCase/API identifiers into readable workspace labels. */
export function humanizeIdentifier(value: string): string {
  const humanized = value
    .trim()
    .replace(/([A-Z]+)([A-Z][a-z])/g, '$1 $2')
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .replace(/[_-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .replace(/\b\w/g, (letter) => letter.toLocaleUpperCase())
  return preserveAcronyms(humanized)
}

// Modules without a configured icon get one from their name, so a collapsed
// rail never shows a column of identical glyphs.
const MODULE_NAME_ICONS: Array<[RegExp, NavIcon]> = [
  [/point of sale|\bpos\b|retail|shop|store/, Store],
  [/account|ledger|finance|bookkeep/, Landmark],
  [/invoice|billing|receivable/, 'receipt'],
  [/tax|compliance|kra/, Scale],
  [/payroll|salary/, Wallet],
  [/\bhr\b|human|people|employee|recruit/, 'users'],
  [/sales|crm|customer|order/, 'cart'],
  [/inventory|stock|product|warehouse/, Warehouse],
  [/purchas|procure|supplier/, Truck],
  [/manufactur|production/, Factory],
  [/project|timesheet/, Briefcase],
  [/asset|property|facility/, Building2],
  [/quality|inspection/, ClipboardCheck],
  [/maintenance|service|repair/, Wrench],
  [/sacco|loan|saving|microfinance/, PiggyBank],
  [/budget|expense|cost/, Calculator],
  [/grant|donor|ngo/, HandCoins],
  [/school|learning|student|course/, GraduationCap],
  [/clinic|health|pharmacy|patient/, Stethoscope],
  [/restaurant|kitchen|food/, Utensils],
  [/hotel|guest/, Hotel],
  [/marketing|campaign/, Megaphone],
  [/construction|site/, HardHat],
]

export function moduleIcon(icon?: string, name = ''): NavIcon {
  const key = (icon || '').replace(/([a-z0-9])([A-Z])/g, '$1-$2').replace(/[_\s]+/g, '-').toLocaleLowerCase()
  // An explicit icon name always wins; the name-based guess is only a fallback.
  if (Object.hasOwn(MODULE_ICONS, key)) return MODULE_ICONS[key]
  const normalized = humanizeIdentifier(name).toLocaleLowerCase()
  return MODULE_NAME_ICONS.find(([pattern]) => pattern.test(normalized))?.[1] ?? Boxes
}

/** A record type's own icon when it configures one; otherwise a neutral page, never the module's icon. */
export function doctypePageIcon(icon: string | undefined, label: string): NavIcon {
  if (icon) return moduleIcon(icon, label)
  // A "… Settings" record type without an icon is configuration, so it keeps the gear.
  return isSettingsDoctype({ name: label, label }) ? Settings : FileText
}

/** A record type whose label matches its module's register view is hidden: the register row stands for it. */
export function pagesBesideRegister<T extends { name: string; label?: string }>(pages: T[], register?: Pick<RegisterEntry, 'label'>): T[] {
  if (!register) return pages
  const registerLabel = register.label.trim().toLocaleLowerCase()
  return pages.filter((doctype) => (doctype.label?.trim() || humanizeIdentifier(doctype.name)).toLocaleLowerCase() !== registerLabel)
}

function normalizeModuleId(value: string): string {
  return value.toLocaleLowerCase().replace(/[^a-z0-9]+/g, '')
}

export function isSettingsDoctype(doctype: { name: string; label?: string }): boolean {
  return /\bsettings$/i.test((doctype.label || doctype.name).trim())
}

type OwnershipLookup = Map<string, Pick<DocType, 'module_owner_id'>>

// The sidebar is built from what the actor may use: supporting records come
// from the permission-filtered navigation, and owner-controlled records only
// appear when the actor-scoped catalog includes their owning module.
export function catalogNavigationModules(modules: ModuleGroup[], catalogModuleIds: string[], ownership: OwnershipLookup): ModuleGroup[] {
  const allowed = new Set(catalogModuleIds.map(normalizeModuleId))
  return modules.flatMap((module) => {
    const doctypes = module.doctypes.filter((doctype) => {
      const owner = ownership.get(doctype.name)?.module_owner_id
      return !owner || allowed.has(normalizeModuleId(owner))
    })
    return doctypes.length > 0 ? [{ ...module, doctypes }] : []
  })
}

// Modules whose only records are "… Settings" singletons are configuration,
// not daily work; they are gathered under one settings group.
export function splitSettingsOnlyModules(modules: ModuleGroup[]): { work: ModuleGroup[]; settings: ModuleGroup['doctypes'] } {
  const work: ModuleGroup[] = []
  const settings: ModuleGroup['doctypes'] = []
  for (const module of modules) {
    const records = module.doctypes.filter((doctype) => !doctype.is_child)
    if (records.length > 0 && records.every(isSettingsDoctype)) settings.push(...records)
    else work.push(module)
  }
  return { work, settings }
}

function preserveAcronyms(value: string): string {
  const acronyms: Record<string, string> = { api: 'API', kra: 'KRA', pos: 'POS', sku: 'SKU' }
  return value.replace(/\b(api|kra|pos|sku)\b/gi, (match) => acronyms[match.toLocaleLowerCase()] ?? match)
}

export function moduleDisplayLabel(module: string): string {
  const key = module.trim().replace(/\s+/g, ' ').toLocaleLowerCase()
  if (MODULE_LABELS[key]) return MODULE_LABELS[key]
  const compactKey = humanizeIdentifier(module).toLocaleLowerCase().replace(/[^a-z0-9]+/g, ' ')
  if (/\b(personal|household|home|family)\b/.test(compactKey)) return 'Home'
  if (/\b(shop|store|cafe|coffee|business|bakery|salon|restaurant)\b/.test(compactKey)) return 'Business'
  return humanizeIdentifier(module)
}

export function screenDisplayLabel(label: string, name: string, route: string): string {
  const value = label.trim()
  const identity = name.trim()
  if (value && value !== identity && !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(value)) return value
  const routeName = route.split('/').filter(Boolean).at(-1) || value || identity
  return humanizeIdentifier(routeName.replace(/[-_]+/g, ' '))
}

/** A single table is already reachable from its DocType; keep only screens
 * that add a distinct task or combine multiple workspace elements in nav. */
export function isDistinctWorkflowScreen(screen: { purpose?: string; status?: string }): boolean {
  return screen.status !== 'retired' && screen.purpose !== 'record_list' && screen.purpose !== 'table_view'
}

export function groupModulesByDisplayLabel(modules: ModuleGroup[]) {
  const groups = new Map<string, { label: string; modules: ModuleGroup[]; doctypes: ModuleGroup['doctypes'] }>()
  for (const module of modules) {
    const label = moduleDisplayLabel(module.label || module.module)
    const current = groups.get(label) ?? { label, modules: [], doctypes: [] }
    current.modules.push(module)
    current.doctypes.push(...module.doctypes)
    groups.set(label, current)
  }
  return [...groups.values()].sort((a, b) => a.label.localeCompare(b.label))
}

/** Preserve each installable module as its own navigation unit. */
export function sortModulesForNavigation(modules: ModuleGroup[]) {
  return [...modules].sort((a, b) => {
    if (a.order != null && b.order != null && a.order !== b.order) return a.order - b.order
    if (a.order != null && b.order == null) return -1
    if (a.order == null && b.order != null) return 1
    return moduleDisplayLabel(a.label || a.module).localeCompare(moduleDisplayLabel(b.label || b.module)) || a.module.localeCompare(b.module)
  })
}

/** Hide noisy/setup types from the rail while keeping them available in their hub.
 * Rows follow the configured order: `sort_order` first, then the order the Engine sent. */
export function sidebarDoctypes(module: ModuleGroup) {
  return [...module.doctypes]
    .filter((doctype) => !doctype.is_child && doctype.show_in_sidebar !== false && !doctype.is_setup && !isSettingsDoctype(doctype))
    .sort((a, b) => {
      if (a.sort_order != null && b.sort_order != null && a.sort_order !== b.sort_order) return a.sort_order - b.sort_order
      if (a.sort_order != null && b.sort_order == null) return -1
      if (a.sort_order == null && b.sort_order != null) return 1
      return 0
    })
}

export function workspaceRoute(route: string) {
  const path = route.startsWith('/workspace') ? route : `/workspace${route.startsWith('/') ? route : `/${route}`}`
  return path.replace(/\/$/, '') || '/workspace'
}

export const OPEN_WORKSPACE_NAVIGATOR_EVENT = 'undakit:open-workspace-navigator'

/** Opens the workspace navigator dialog from any search control. */
export function openWorkspaceNavigator() {
  window.dispatchEvent(new Event(OPEN_WORKSPACE_NAVIGATOR_EVENT))
}

export type RegisterEntry = { label: string; route: string; module: string; icon?: string }

/** The row icon of a register view: its configured icon, else the till's cart. */
export function registerEntryIcon(entry: Pick<RegisterEntry, 'icon' | 'label'>): NavIcon {
  return entry.icon ? moduleIcon(entry.icon, entry.label) : ShoppingCart
}

// The Engine prefixes the package of a screen with "tenant."; compare modules
// by their bare name so "POS" and "tenant.pos" are the same module.
function declaredModuleKey(value: string): string {
  return normalizeModuleId(value.replace(/^tenant\./i, ''))
}

/** Whether a declared module name ("POS" or "tenant.pos") names this module group by its id or its label. */
export function screenBelongsToModule(declared: string, module: ModuleGroup): boolean {
  if (!declared) return false
  const key = declaredModuleKey(declared)
  return [module.module, module.label].filter(Boolean).some((value) => declaredModuleKey(value) === key)
}

/** The register-type screen each module offers as its primary entry, keyed by
 * module name. Navigation views reach every actor; the manifest list (admin
 * only) adds registers declared as page manifests. Only the modules passed in
 * (already filtered by the actor's permissions and catalog) can gain an entry. */
export function moduleRegisterEntries(
  modules: ModuleGroup[],
  views: ViewNavItem[] = [],
  screens: PageManifestListEntry[] = [],
): Map<string, RegisterEntry> {
  const registers: Array<ViewNavItem | PageManifestListEntry> = [
    ...views.filter((view) => view.type === 'register'),
    ...screens.filter((screen) => screen.layout === 'register' && screen.status !== 'retired'),
  ].filter((screen) => screen.module && screen.route)
  const entries = new Map<string, RegisterEntry>()
  for (const module of modules) {
    const keys = [module.module, module.label].filter(Boolean).map(declaredModuleKey)
    const match = registers.find((screen) => keys.includes(declaredModuleKey(screen.module)))
    if (match) entries.set(module.module, { label: screenDisplayLabel(match.label, match.name, match.route), route: workspaceRoute(match.route), module: module.module, icon: 'icon' in match ? match.icon : undefined })
  }
  return entries
}
