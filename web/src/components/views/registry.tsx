import type { CatalogueSource } from '@/lib/till-catalogue'
import { doctypeSchemaQuery, preloadRecordFormProps } from '@/lib/api/doctype-schema'
import { blankDateDefaults } from '@/components/forms/form-runtime'
import { bulkChangeSummary } from './bulk-change-message'
import { RecordColumnsChooser } from './RecordColumnsChooser'
import { RecordTableHeader } from './RecordTableHeader'
import { RecordTableRow, type RecordTableRowActions } from './RecordTableRow'
import { focusBarTransform, isCheckedValue, quickEntryInputType } from './record-table-cell'
import { RecordBulkBar } from './RecordBulkBar'
import { RecordPhoneList } from './RecordPhoneList'
import { RecordCardGrid, RecordCardsSkeleton, type RecordCardModel } from './RecordCardGrid'
import { RecordBoard } from './RecordBoard'
import { RecordCalendar } from './RecordCalendar'
import { cardInitials, cardLayout } from './record-cards'
import { valueOf } from './record-calendar'
import { calendarDateField, RecordViewRouteContext } from './record-views'
import { useRecordWorkflow } from './use-record-workflow'
import { transitionMayRun } from '@/lib/record-workflow'
import type { BulkAction } from './record-bulk-actions'
import { cn } from '@/lib/utils'
import { toast } from '@/components/ui/toast'
import { EmptyState } from '@/components/ui/empty-state'
import { SkeletonRows } from '@/components/ui/skeleton'
import { Kbd } from '@/components/ui/kbd'
import React, { type ComponentType } from 'react'
import { useQueries, useQuery, useQueryClient } from '@tanstack/react-query'
import { DocumentForm } from '../forms/DocumentForm'
import { LinkField } from '../forms/LinkField'
import { formatDisplayDate, formatDisplayNumber } from '@/lib/formatters'
import { formatCurrency, resolvePrecision, useSiteSettings } from '@/lib/site-settings'
import { formatTableDate } from './table-format'
import { fetchUserDirectoryByNames, type UserDirectoryEntry } from '@/lib/api/system'
import { getSitePrefix } from '@/lib/basepath'
import { StatCard } from '../charts/StatCard'
import { MetricRow } from '@/components/dashboard/DashboardLayout'
import { FrankenChart } from '../charts/FrankenChart'
import { EmptyPanel } from '@/components/dashboard/EmptyPanel'
import { TimeSeriesChart } from '../charts/TimeSeriesChart'
import { FrankenBadge, FrankenButton, FrankenCard, FrankenInput, FrankenTable } from './FrankenComponents'
import { Button, Input, SelectField } from './StudioPrimitives'
import { DatePicker } from '@/components/ui/date-picker'
import { MoneyInput } from '@/components/ui/money-input'
import { ConfirmDialog } from '@/components/ui/confirm-dialog'
import { ComparisonMetric, DataProvenance, DataQuality, QuerySummary, RefreshState } from './ReportingComponents'
import { createDocument, deleteDocument, fetchDocument, fetchList, updateDocument } from '@/lib/api/resources'
import { Search } from 'lucide-react'
import { DesignIcon } from '@/components/ui/design-icon'
import { SegmentedControl } from '@/components/ui/segmented'
import type { DocType, Field } from '@/types/undakit'
import { humanizeIdentifier } from '@/components/layout/module-navigation'
import { Checkbox } from '@/components/ui/checkbox'
import { Chip } from '@/components/ui/chip'
import { quickEntryRowVisible, RECORD_CREATE_EVENT, recordCreateAction, requestRecordCreate } from './record-create'
import { useRecordTableSavedViews } from './record-table-saved-views'
import { isTypingTarget } from '@/components/layout/keyboard-shortcuts'
import { RecordPanel } from './RecordPanel'
import { RecordPanelRouteContext, useSplitView } from './record-panel-route'
import { readPhoneTablePreference, useTouchPhone, writePhoneTablePreference } from '@/lib/phone-view'
import { useUIStore } from '@/lib/ui-store'
import { useAuthStore } from '@/lib/auth-store'
import { activeFilterRules, filterKindOf, ruleToServerFilter, rowMatchesAnyFilter, serverFilters } from '@/lib/list-filters'
import { RecordFilterBuilder } from './RecordFilterBuilder'
import { RecordSortPanel } from './RecordSortPanel'
import { RecordPaging, RecordSelectAllBar } from './RecordPaging'
import { recordNoun, recordTypePlural } from './record-type-label'
import { formatSortLevels, nextSortLevels, parseSortLevels, type SortLevel } from './record-sort'
import { isOwnerControlledDocType } from './owned-module-policy'
import { Badge } from './StudioPrimitives'
import { statusTone } from '@/lib/status-tone'

export interface ViewComponentProps {
  config: RegisteredComponentConfig
  data?: any
  resources?: Record<string, { kind?: string; data?: any; message?: string }>
  searchValue?: string
  /** The group the user picked in a category filter; empty for All. */
  filterValue?: string
  /** The server sort of a record table, in the list API's `field ASC|DESC` form; empty for the default order. */
  orderBy?: string
  /** Paged device-cache source of the bound published query, when the view has one (product finder). */
  catalogue?: CatalogueSource | null
  /** Paged device-cache source of the bound stock resource role, when the view binds one (product finder). */
  stockCatalogue?: CatalogueSource | null
  /** The open till session's location, the value the register context maps to `location`. Null when there is no session. */
  sessionLocation?: string | null
  /** Opens the camera scanner. Absent until camera scanning ships, so the camera button stays hidden. */
  onScan?: () => void
  /** Runs the component's bound lookup query with the given input and returns its rows. */
  lookup?: (input: Record<string, unknown>) => Promise<Record<string, unknown>[]>
  isLoading?: boolean
  disabled?: boolean
  readonly?: boolean
  children?: React.ReactNode
  onAction: (actionId: string, context: Record<string, any>) => Promise<any> | void
}

export interface RegisteredComponentConfig {
  id: string
  type: string
  /** Component contract version; 2 binds published queries. */
  version?: number
  region: string
  label?: string
  source_doctype?: string
  capabilities?: string[]
  bindings?: Record<string, string>
  resource_bindings?: Record<string, string>
  /** Operation inputs read from page resources, as `{input: "resource.field"}`. */
  context?: Record<string, string>
  actions?: Array<{ id: string; trigger: string; type: string; config?: Record<string, any> }>
  desktop_columns?: string[]
  mobile_columns?: string[]
  components?: RegisteredComponentConfig[]
  position: number
  span?: number
}

export function resolveRecordTableTitle(configuredTitle: string | undefined, doctype: string, compact = false): string {
  if (compact) return 'Recent records'
  const title = configuredTitle?.trim() || ''
  const normalized = title.toLowerCase()
  const source = doctype.trim()
  if (!source) return title || 'Records'
  if (normalized === `${source} records`.toLowerCase()) return 'Records'
  // Generated manifests can contain an already-plural table label, or a
  // naively pluralized variant such as “All Billses”. Prefer the table's
  // canonical name for these generic list headings.
  if (/^all\s+/i.test(title)) return `All ${recordTypePlural(source)}`
  if (!title || ['record table', 'table', 'records', 'record list', 'table view'].includes(normalized)) {
    return `All ${recordTypePlural(source)}`
  }
  return title
}

const NON_GRID_FIELD_TYPES = new Set(['Section Break', 'Column Break', 'Heading', 'Table', 'Password', 'JSON'])

export function selectUsefulTableColumns(configured: string[], fields: readonly Field[], titleField: string): string[] {
  const selected = [...new Set(configured.filter(Boolean))]
  const titleIsDisplayable = titleField === 'name' || fields.some((field) =>
    field.fieldname === titleField && !field.hidden && !NON_GRID_FIELD_TYPES.has(field.fieldtype),
  )
  if (titleIsDisplayable && !selected.includes(titleField)) selected.unshift(titleField)
  if (selected.length >= 3) return selected
  const candidates = fields
    .filter((field) => !field.hidden && !NON_GRID_FIELD_TYPES.has(field.fieldtype) && !selected.includes(field.fieldname))
    .map((field, index) => ({field, index, score: gridFieldPriority(field, titleField)}))
    .sort((a, b) => a.score - b.score || a.index - b.index)
    .map(({field}) => field.fieldname)
  return [...selected, ...candidates].slice(0, Math.max(4, selected.length))
}

// Phone row fields: the configured mobile_columns in order (title, sub line, right-hand value); unset, the design default.
export function selectPhoneRowColumns(configured: readonly string[] | undefined, visible: readonly string[], titleField: string, isNumeric: (column: string) => boolean): { title: string; sub: string[]; value?: string } {
  if (configured?.length) {
    const [title, ...rest] = configured.filter((column) => visible.includes(column))
    const value = rest.find((column) => isNumeric(column))
    return { title: title ?? titleField, sub: rest.filter((column) => column !== value), value }
  }
  return {
    title: titleField,
    sub: visible.filter((column) => column !== titleField).slice(0, 2),
    value: visible.find((column) => isNumeric(column)),
  }
}

function gridFieldPriority(field: Field, titleField: string): number {
  if (field.fieldname === titleField) return -10
  if (field.in_list_view) return -6
  if (field.reqd) return -5
  const label = `${field.fieldname} ${field.label}`.toLocaleLowerCase().replace(/[^a-z0-9]+/g, ' ')
  if (/amount|total|balance|price|cost|quantity|qty|stock|paid|due/.test(label)) return -4
  if (/status|state|date|time|category|priority|owner|customer|supplier/.test(label) || ['Date', 'Datetime', 'Select', 'Link', 'User'].includes(field.fieldtype)) return -3
  if (['Currency', 'Int', 'Float', 'Percent'].includes(field.fieldtype)) return -2
  return 0
}

export type ViewCapability =
  | 'tables'
  | 'forms'
  | 'detail'
  | 'lists'
  | 'cards'
  | 'filters'
  | 'workflow'
  | 'split'
  | 'kanban'
  | 'calendar'
  | 'dashboard'
  | 'charts'
  | 'analytics'
  | 'scanner'
  | 'commerce'
  | 'document'
  | 'wizard'
  | 'public'
  | 'print'

type ComponentEntry = {
  component: ComponentType<ViewComponentProps>
  requiredCapabilities?: ViewCapability[]
  preload?: () => Promise<unknown>
}

const createLazyEntry = (
  loader: () => Promise<{ default: ComponentType<ViewComponentProps> }>,
  requiredCapabilities: ViewCapability[] = [],
): ComponentEntry => ({
  component: React.lazy(loader),
  preload: loader,
  requiredCapabilities,
})

const createStaticEntry = (
  component: ComponentType<ViewComponentProps>,
  requiredCapabilities: ViewCapability[] = [],
): ComponentEntry => ({
  component,
  requiredCapabilities,
})

export function resolveUserLabel(value: string, users: readonly UserDirectoryEntry[]): string {
  const user = users.find((candidate) => candidate.name === value)
  return user ? (user.full_name || user.email || user.name) : 'Workspace user unavailable'
}

export function formatRecordValue(value: unknown, field?: Pick<Field, 'fieldname' | 'fieldtype' | 'precision'>, currency = 'KES', currencyPrecision?: number | null): string {
  if (value == null || value === '') return '—'
  if (field?.fieldtype === 'Currency') return formatCurrency(value, currency, resolvePrecision(field.precision, currencyPrecision))
  if (field?.fieldtype === 'Check') return isCheckedValue(value) ? 'Yes' : 'No'
  if (field?.fieldtype === 'Time') {
    const match = String(value).match(/^(\d{1,2}):(\d{2})(?::\d{2})?(?:\.\d+)?$/)
    if (match) return `${match[1].padStart(2, '0')}:${match[2]}`
  }
  return formatDisplayDate(value, field?.fieldname || '') || String(value)
}

export function resolveRecordTableTitleValue(
  row: Record<string, any>,
  titleField: string,
  fields: readonly Field[],
  doctype: string,
  currency = 'KES',
): string {
  const title = row[titleField]
  if (title != null && String(title).trim()) return String(title)
  const dateField = fields.find((field) => ['Date', 'Datetime'].includes(field.fieldtype) && row[field.fieldname] != null && row[field.fieldname] !== '')
  if (dateField) return `${humanizeIdentifier(doctype)} · ${formatRecordValue(row[dateField.fieldname], dateField, currency)}${row.name ? ` · ${row.name}` : ''}`
  const fallbackField = fields.find((field) => field.in_list_view && field.fieldtype !== 'Table' && !field.hidden && row[field.fieldname] != null && row[field.fieldname] !== '')
  if (fallbackField) return formatRecordValue(row[fallbackField.fieldname], fallbackField, currency)
  if (row.name) return String(row.name)
  return humanizeIdentifier(doctype)
}

export function summarizeRecordTableChildren(
  children: readonly Record<string, any>[],
  childDoctype: Pick<DocType, 'title_field' | 'fields'>,
  resolveLinkLabel: (doctype: string, name: string) => string | undefined,
  currency = 'KES',
): string[] {
  const titleField = childDoctype.title_field || childDoctype.fields.find((field) => field.fieldtype === 'Link')?.fieldname || 'name'
  const titleDefinition = childDoctype.fields.find((field) => field.fieldname === titleField)
  const quantityField = childDoctype.fields.find((field) => /^(quantity|qty|count)$/i.test(field.fieldname))
  const amountField = childDoctype.fields.find((field) => /^(line_amount|line_total|amount)$/i.test(field.fieldname))
  return children.map((child) => {
    const rawTitle = String(child[titleField] || child.name || '')
    const title = titleDefinition?.fieldtype === 'Link'
      ? resolveLinkLabel(titleDefinition.options, rawTitle) || rawTitle
      : rawTitle
    const quantity = quantityField && child[quantityField.fieldname] != null ? ` × ${child[quantityField.fieldname]}` : ''
    const amount = amountField && child[amountField.fieldname] != null
      ? ` · ${formatCurrency(child[amountField.fieldname], currency)}`
      : ''
    return `${title || 'Item'}${quantity}${amount}`
  })
}

function inlineCellValue(field: Field, value: unknown): string {
  if (value == null) return ''
  if (field.fieldtype === 'Currency') return String(value).replace(/[^\d.-]/g, '')
  if (field.fieldtype !== 'Datetime') return String(value)
  const date = new Date(String(value))
  if (Number.isNaN(date.getTime())) return String(value)
  const local = new Date(date.getTime() - date.getTimezoneOffset() * 60_000)
  return local.toISOString().slice(0, 19)
}

export function classifyInlineCellConflict(previous: unknown, mine: unknown, latest: unknown): 'already_saved' | 'retry_latest' | 'review' {
  if (sameCellValue(latest, mine)) return 'already_saved'
  if (sameCellValue(latest, previous)) return 'retry_latest'
  return 'review'
}

export function quickEntryKeyboardAction(key: string, shiftKey: boolean, rowIndex: number, rowCount: number, fieldIndex: number, fieldCount: number): 'next_cell' | 'next_row' | 'previous_row' | 'append_row' | 'save' | null {
  if (key !== 'Enter' && key !== 'Tab') return null
  const nextField = fieldIndex + (shiftKey ? -1 : 1)
  if (nextField >= 0 && nextField < fieldCount) return 'next_cell'
  if (shiftKey && rowIndex > 0) return 'previous_row'
  if (!shiftKey && rowIndex < rowCount - 1) return 'next_row'
  if (key === 'Tab' && !shiftKey) return 'append_row'
  if (key === 'Enter' && !shiftKey) return 'save'
  return null
}

type BulkFieldChoice = { label: string; field: string; options: Array<{ text: string; value: string }> }
type BulkUndoEntry = { rowName: string; field: string; previous: unknown; version: string }
function isNumericType(fieldtype?: string): boolean {
  return ['Currency', 'Int', 'Float', 'Percent'].includes(fieldtype || '')
}

// The title column always comes first and cannot be hidden; the stored order fills in the rest, new columns go last.
function orderColumns(columns: string[], storedOrder: string[], titleField: string): string[] {
  const ordered = [...storedOrder.filter((column) => columns.includes(column)), ...columns.filter((column) => !storedOrder.includes(column))]
  const rest = ordered.filter((column) => column !== titleField)
  return columns.includes(titleField) ? [titleField, ...rest] : rest
}

function RecordTable(props: ViewComponentProps) {
  const { data, isLoading } = props
  const queryClient = useQueryClient()
  const [quickEntryOpen, setQuickEntryOpen] = React.useState(false)
  const [quickEntryRows, setQuickEntryRows] = React.useState<Record<string, any>[]>([{}])
  const [quickEntrySaving, setQuickEntrySaving] = React.useState(false)
  const [quickEntryMessage, setQuickEntryMessage] = React.useState('')
  const [editingCell, setEditingCell] = React.useState<{ row: Record<string, any>; field: string; value: string; version: string } | null>(null)
  const [selectedCell, setSelectedCell] = React.useState<{ rowName: string; field: string } | null>(null)
  const [selectedRecordNames, setSelectedRecordNames] = React.useState<Set<string>>(() => new Set())
  // The open record is URL state when the list route provides it; otherwise it lives here.
  const recordRoute = React.useContext(RecordPanelRouteContext)
  const [localOpenRecordName, setLocalOpenRecordName] = React.useState<string | null>(null)
  const openRecordName = recordRoute ? recordRoute.name : localOpenRecordName
  // A new record opens the same panel with no record name yet; the route supplies that mode.
  const creatingRecord = recordRoute?.creating ?? false
  const startEditing = recordRoute?.editing ?? false
  const setOpenRecordName = (name: string | null, options: { replace: boolean }) => {
    if (recordRoute) recordRoute.setName(name, options)
    else setLocalOpenRecordName(name)
  }
  // With a record open at split width, the list narrows to the left of the panel and its toolbar wraps.
  const narrowList = useSplitView() && (openRecordName !== null || creatingRecord)
  // The Cards view replaces the table and the phone list; quick entry works on table rows, so it keeps the table while open.
  const recordViewRoute = React.useContext(RecordViewRouteContext)
  // On a touch phone the cards are the default; "Show full table" switches this device to the table, and remembers it.
  const touchPhone = useTouchPhone()
  const [fullTableChoice, setFullTableChoice] = React.useState(readPhoneTablePreference)
  const fullTablePhone = touchPhone && fullTableChoice
  const chooseFullTable = (on: boolean) => {
    writePhoneTablePreference(on)
    setFullTableChoice(on)
  }
  // The keyboard row: the one row ↑/↓ and J/K move to; it starts on the first row.
  const [focusedRow, setFocusedRow] = React.useState(0)
  const [bulkDeleteOpen, setBulkDeleteOpen] = React.useState(false)
  const [bulkActionBusy, setBulkActionBusy] = React.useState(false)
  const [inlineSaving, setInlineSaving] = React.useState(false)
  const [inlineUndo, setInlineUndo] = React.useState<{ rowName: string; field: string; previous: unknown; version: string } | null>(null)
  // True when "select all matching" was chosen. Any change to the selection clears it.
  const [selectAllMatching, setSelectAllMatching] = React.useState(false)
  const userRoles = useAuthStore((state) => state.user?.roles)
  const [inlineConflict, setInlineConflict] = React.useState<{ rowName: string; rowLabel: string; field: string; mine: unknown; latest: Record<string, any> } | null>(null)
  const [inlineVersions, setInlineVersions] = React.useState<Record<string, string>>({})
  const [inlineError, setInlineError] = React.useState<{ rowName: string; field: string; message: string } | null>(null)
  const cancelInlineBlurRef = React.useRef<string | null>(null)
  const quickEntryRefs = React.useRef<Array<HTMLInputElement | HTMLSelectElement | null>>([])
  const tableScrollRef = React.useRef<HTMLDivElement | null>(null)
  const searchRef = React.useRef<HTMLInputElement | null>(null)
  const savedViews = useRecordTableSavedViews()
  const density = useUIStore((state) => state.density)
  const setDensity = useUIStore((state) => state.setDensity)
  const tableId = React.useId()
  const headerId = (column: string) => `${tableId}-col-${column}`
  const doctype = String(props.config.source_doctype || '')
  const siteSettings = useSiteSettings()
  const currency = siteSettings.data?.currency || 'KES'
  const currencyPrecision = siteSettings.data?.currency_precision
  React.useEffect(() => {
    if (!Array.isArray(data?.data)) return
    setInlineVersions((current) => {
      let next = current
      for (const row of data.data as Record<string, any>[]) {
        if (typeof row.name !== 'string' || typeof row._version !== 'string' || current[row.name] === row._version) continue
        if (next === current) next = { ...current }
        next[row.name] = row._version
      }
      return next
    })
  }, [data?.data])
  const schemaQuery = useQuery({
    ...doctypeSchemaQuery(doctype),
    enabled: Boolean(doctype),
  })
  const workflow = useRecordWorkflow(doctype, schemaQuery.data)
  const requestedColumns = props.config.desktop_columns || Object.keys(data?.data?.[0] || {}).filter((key) => !key.startsWith('_'))
  const schemaFields = schemaQuery.data?.doctype.fields || []
  const titleField = schemaQuery.data?.doctype.title_field || 'name'
  const configuredColumns = selectUsefulTableColumns(requestedColumns, schemaFields, titleField)
  const canCreate = schemaQuery.data?.permissions?.create === true
  const canEdit = schemaQuery.data?.permissions?.write === true
  const canDelete = schemaQuery.data?.permissions?.delete === true
  const fieldByName = React.useMemo(() => new Map(schemaFields.map((field) => [field.fieldname, field])), [schemaFields])
  const listColumns = configuredColumns.filter((column: string) => column !== 'name' || titleField === 'name')
  const columnState = useUIStore((store) => store.columnStates[doctype])
  const setColumnState = useUIStore((store) => store.setColumnState)
  // Every list column in the user's order; the hidden ones stay in the chooser, the rest are the table's columns.
  const allColumns = orderColumns(listColumns, columnState?.order ?? [], titleField)
  const hiddenColumns = columnState?.hidden ?? []
  const columns = allColumns.filter((column: string) => column === titleField || !hiddenColumns.includes(column))
  const sortLevels = parseSortLevels(props.orderBy)
  const sortableFields = allColumns
    .filter((column: string) => !fieldByName.get(column)?.computed)
    .map((column: string) => ({ key: column, label: fieldByName.get(column)?.label || formatColumnLabel(column), fieldtype: fieldByName.get(column)?.fieldtype }))
  const changeSort = (levels: SortLevel[]) => props.onAction('sort', { orderBy: formatSortLevels(levels) })
  const filterState = useUIStore((store) => store.filterStates[doctype])
  const setFilterState = useUIStore((store) => store.setFilterState)
  // TODO(design-data): "any" is matched on the loaded page; the list API has no OR filter.
  const anyFilters = filterState?.match === 'any' ? activeFilterRules(filterState).map(ruleToServerFilter) : []
  const pageRows: Record<string, any>[] = (Array.isArray(data?.data) ? data.data : []).filter((row: Record<string, unknown>) => rowMatchesAnyFilter(row, anyFilters))
  // The page header shows this list's own match count, so it always agrees with the rows.
  // TODO(design-data): "any" is matched on the loaded page only, so its count is the page count, not the server total.
  const serverTotal = typeof data?.meta?.total === 'number' ? data.meta.total : undefined
  const listMatches = anyFilters.length > 0 ? pageRows.length : serverTotal
  const setListMatches = useUIStore((store) => store.setListMatches)
  React.useEffect(() => {
    if (!doctype || listMatches === undefined) return
    setListMatches(doctype, listMatches)
    return () => setListMatches(doctype, undefined)
  }, [doctype, listMatches, setListMatches])
  const filterFields = allColumns.map((column: string) => fieldByName.get(column)).filter((field): field is Field => Boolean(field && filterKindOf(field)))
  const tableFields = schemaFields.filter((field) => field.fieldtype === 'Table' && allColumns.includes(field.fieldname) && field.options)
  const tableFieldSchemas = useQueries({
    queries: tableFields.map((field) => ({
      ...doctypeSchemaQuery(field.options),
    })),
  })
  const tableDetails = useQueries({
    queries: pageRows.map((row) => ({
      queryKey: ['resource', doctype, row.name, 'record-table-child-rows'],
      queryFn: () => fetchDocument(doctype, String(row.name)),
      enabled: tableFields.length > 0 && Boolean(doctype && row.name),
      staleTime: 60_000,
      retry: false,
    })),
  })
  const quickEntryTypes = new Set(['Data', 'Int', 'Float', 'Currency', 'Percent', 'Check', 'Date', 'Time', 'Select', 'Link'])
  const quickEntryFields = allColumns.map((column: string) => fieldByName.get(column)).filter((field): field is Field =>
    Boolean(field && quickEntryTypes.has(field.fieldtype) && (field.fieldtype !== 'Link' || field.options) && !field.read_only && !field.computed),
  )
  // Quick entry and the filter builder use every list column; the table shows the visible ones, and quick entry shows all while it is open.
  const shownColumns = quickEntryOpen && quickEntryFields.length > 0 ? allColumns : columns
  const requiredFields = schemaFields.filter((field) => field.reqd && !field.read_only && !field.computed)
  const canQuickCreate = canCreate && quickEntryFields.length > 0 && requiredFields.every((field) => quickEntryFields.some((candidate) => candidate.fieldname === field.fieldname))
  React.useEffect(() => {
    if (!/records? added\.$/.test(quickEntryMessage)) return
    const timer = window.setTimeout(() => setQuickEntryMessage(''), 5000)
    return () => window.clearTimeout(timer)
  }, [quickEntryMessage])
  React.useEffect(() => {
    const onCreate = (event: Event) => {
      const requested = event instanceof CustomEvent && typeof event.detail?.doctype === 'string' ? event.detail.doctype : ''
      const action = recordCreateAction(requested, doctype, { canCreate, canQuickCreate, compact: props.config.region === 'side', touchPhone })
      if (action === 'new_form') props.onAction('create', { doctype })
      if (action !== 'quick_entry') return
      setQuickEntryOpen(true)
      setQuickEntryRows([blankDateDefaults(schemaFields)])
      setQuickEntryMessage('')
      window.requestAnimationFrame(() => {
        const row = tableScrollRef.current?.querySelector<HTMLElement>('[data-quick-entry-row]')
        // On a narrow screen the grid (and its entry row) is hidden behind the
        // card list, so the row cannot be typed into: open the full form instead.
        if (!quickEntryRowVisible(row)) {
          setQuickEntryOpen(false)
          void props.onAction('create', { doctype })
          return
        }
        quickEntryRefs.current[0]?.focus()
        row?.scrollIntoView?.({ block: 'nearest' })
      })
    }
    window.addEventListener(RECORD_CREATE_EVENT, onCreate)
    return () => window.removeEventListener(RECORD_CREATE_EVENT, onCreate)
  }, [canCreate, canQuickCreate, doctype, props.config.region, props.onAction, schemaFields, touchPhone])
  const userFields = schemaFields
    .filter((field) => field.fieldtype === 'User' && allColumns.includes(field.fieldname))
    .map((field) => field.fieldname)
  const linkFields = schemaFields.filter((field) => field.fieldtype === 'Link' && allColumns.includes(field.fieldname) && field.options)
  const childLinkFields = tableFieldSchemas.flatMap((query) => query.data?.doctype?.fields || [])
    .filter((field) => field.fieldtype === 'Link' && field.options)
  const linkTargets = [...new Set([...linkFields, ...childLinkFields].map((field) => field.options))]
  const linkTargetSchemas = useQueries({
    queries: linkTargets.map((target) => ({
      ...doctypeSchemaQuery(target),
    })),
  })
  const linkNamesByTarget = React.useMemo(() => {
    const namesByTarget = new Map<string, Set<string>>(linkTargets.map((target) => [target, new Set<string>()]))
    for (const field of linkFields) {
      for (const row of pageRows) {
        const value = String(row[field.fieldname] || '')
        if (value) namesByTarget.get(field.options)?.add(value)
      }
    }
    for (let rowIndex = 0; rowIndex < pageRows.length; rowIndex++) {
      const detail = tableDetails[rowIndex]?.data
      for (let tableIndex = 0; tableIndex < tableFields.length; tableIndex++) {
        const tableField = tableFields[tableIndex]
        const childFields = tableFieldSchemas[tableIndex]?.data?.doctype?.fields || []
        const childLinks = childFields.filter((field) => field.fieldtype === 'Link' && field.options)
        const children = Array.isArray(detail?.[tableField.fieldname]) ? detail[tableField.fieldname] : []
        for (const child of children) {
          for (const field of childLinks) {
            const value = String(child[field.fieldname] || '')
            if (value) namesByTarget.get(field.options)?.add(value)
          }
        }
      }
    }
    return new Map([...namesByTarget].map(([target, names]) => [target, [...names]]))
  }, [pageRows, linkFields, linkTargets.join('|'), tableDetails, tableFields, tableFieldSchemas])
  const linkTargetRecords = useQueries({
    queries: linkTargets.map((target, index) => {
      const names = linkNamesByTarget.get(target) || []
      const targetDoctype = linkTargetSchemas[index]?.data?.doctype
      const targetTitleField = targetDoctype?.title_field || 'name'
      return {
        queryKey: ['resource', target, 'record-table-labels', names, targetTitleField],
        queryFn: () => fetchList(target, {
          limit: Math.max(names.length, 1),
          fields: [...new Set(['name', targetTitleField])],
          filters: JSON.stringify([['name', 'in', names]]),
        }),
        enabled: names.length > 0 && Boolean(targetDoctype),
        staleTime: 60_000,
        retry: false,
      }
    }),
  })
  const linkLabels = React.useMemo(() => new Map<string, Map<string, string>>(linkTargets.map((target, index) => {
    const title = linkTargetSchemas[index]?.data?.doctype?.title_field || 'name'
    const labels = new Map<string, string>()
    for (const record of linkTargetRecords[index]?.data?.data || []) {
      const name = String(record.name || '')
      const label = String(record[title] || '')
      if (name) labels.set(name, label && label !== name ? label : name)
    }
    return [target, labels]
  })), [linkTargets.join('|'), linkTargetSchemas, linkTargetRecords])
  const userValues = React.useMemo(() => [...new Set<string>((data?.data || [])
    .flatMap((row: Record<string, unknown>) => userFields.map((field) => String(row[field] ?? '')).filter(Boolean)))].slice(0, 100), [data, userFields])
  const userQuery = useQuery({
    queryKey: ['user-directory', getSitePrefix(), 'names', userValues],
    queryFn: () => fetchUserDirectoryByNames(userValues),
    enabled: userValues.length > 0,
    staleTime: 60_000,
    retry: false,
  })
  const userLabels = React.useMemo(() => new Map<string, string>(userValues.map((name) => {
    const user = userQuery.data?.find((candidate) => candidate.name === name)
    return [name, user ? resolveUserLabel(name, [user]) : userQuery.isPending ? 'Loading user…' : 'Workspace user unavailable']
  })), [userValues, userQuery.data, userQuery.isPending])
  const configuredTableTitle = props.config.label?.trim()
  const compactTable = props.config.region === 'side'
  const tableTitle = resolveRecordTableTitle(configuredTableTitle, doctype, compactTable)
  React.useEffect(() => setSelectedRecordNames(new Set()), [data?.data])
  // "/" focuses the search field; Esc clears the selection. Typing targets keep their keys.
  React.useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (isTypingTarget(event.target)) return
      if (event.key === '/' && !event.ctrlKey && !event.metaKey && !event.altKey && !event.shiftKey && searchRef.current) {
        event.preventDefault()
        searchRef.current.focus()
      }
      if (event.key === 'Escape' && selectedRecordNames.size > 0 && !bulkDeleteOpen) setSelectedRecordNames(new Set())
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [selectedRecordNames.size, bulkDeleteOpen])
  const cardsShown = recordViewRoute?.view === 'cards' && !quickEntryOpen
  const boardShown = recordViewRoute?.view === 'board' && !quickEntryOpen && Boolean(workflow)
  const calendarField = calendarDateField(schemaFields)
  const calendarShown = recordViewRoute?.view === 'calendar' && !quickEntryOpen && Boolean(workflow) && calendarField !== undefined
  // A calendar that started a new record hands the panel the day it was started on.
  const createOn = recordRoute?.createOn
  const calendarFieldname = calendarField?.fieldname
  const createDefaults = React.useMemo(() => (createOn && calendarFieldname ? { [calendarFieldname]: createOn } : undefined), [createOn, calendarFieldname])
  if (isLoading) {
    if (cardsShown) return <section className="undakit-record-table min-w-0" aria-label={tableTitle}><RecordCardsSkeleton label={tableTitle.toLowerCase()} /></section>
    return (
      <section className="undakit-record-table min-w-0" aria-label={tableTitle}>
        <div className="hidden overflow-auto rounded-ws-card border border-ws-line bg-ws-paper @min-[761px]/ws:block">
          <SkeletonRows label={tableTitle.toLowerCase()} rows={8} columns={Math.max(columns.length, 4)} />
        </div>
      </section>
    )
  }
  const hasRows = Boolean(data?.data?.length)
  const total = Number(data.meta?.total || data.data.length)
  const pageSize = Math.min(200, Math.max(1, Number(data.meta?.limit || 50)))
  const page = Number(data.meta?.page || 1)
  const visibleRows = data.data.slice(0, pageSize)
  const keyboardRow = Math.min(focusedRow, Math.max(visibleRows.length - 1, 0))
  // Owner-controlled record types have no generic record read, so their rows open the full record route instead of the panel.
  const openRecord = (name: string) => {
    const doctypeSchema = schemaQuery.data?.doctype
    if (doctypeSchema && isOwnerControlledDocType(doctypeSchema)) props.onAction('select', { name })
    else setOpenRecordName(name, { replace: false })
  }
  // Opens the row at this index in the panel and moves the keyboard row onto it.
  const openRowAt = (index: number) => {
    const row = visibleRows[index]
    if (!row) return
    setOpenRecordName(String(row.name), { replace: true })
    setFocusedRow(index)
    tableScrollRef.current?.querySelector<HTMLElement>(`[data-record-row="${index}"]`)?.focus()
  }
  const openIndex = openRecordName ? visibleRows.findIndex((row: Record<string, unknown>) => String(row.name) === openRecordName) : -1
  const moveKeyboardRow = (event: React.KeyboardEvent<HTMLDivElement>) => {
    // With the panel open, J and K are the panel's next and previous keys (it handles them on the window).
    if (isTypingTarget(event.target) || event.ctrlKey || event.metaKey || event.altKey || visibleRows.length === 0) return
    if (openRecordName && (event.key === 'j' || event.key === 'k')) return
    const last = visibleRows.length - 1
    const next = event.key === 'ArrowDown' || event.key === 'j' ? Math.min(keyboardRow + 1, last)
      : event.key === 'ArrowUp' || event.key === 'k' ? Math.max(keyboardRow - 1, 0)
        : null
    if (next === null) return
    event.preventDefault()
    if (openRecordName) { openRowAt(next); return }
    setFocusedRow(next)
    tableScrollRef.current?.querySelector<HTMLElement>(`[data-record-row="${next}"]`)?.focus()
  }
  // The status pill on phone rows needs the status column to be visible, the same column the table cell treats as status.
  const statusColumn = columns.find((column: string) => column === (workflow?.state_field || 'status'))
  // Once the person has chosen columns, the chooser decides what each card shows; until then the design default applies.
  const phoneRow = selectPhoneRowColumns(columnState ? undefined : props.config.mobile_columns, columns, titleField, (column) => isNumericType(fieldByName.get(column)?.fieldtype))
  const phoneRowBadge = (row: Record<string, unknown>) => statusColumn && row[statusColumn] != null && row[statusColumn] !== ''
    ? <Badge className="h-5 px-[7px]" dot={false} tone={statusTone(row[statusColumn], { workflow, docStatus: typeof row.doc_status === 'number' ? row.doc_status : undefined })}>{String(row[statusColumn])}</Badge>
    : undefined
  const visibleNames = visibleRows.map((row: Record<string, any>) => String(row.name || '')).filter(Boolean)
  const selectedVisibleRows = visibleRows.filter((row: Record<string, any>) => selectedRecordNames.has(String(row.name)))
  const selectedVisibleCount = visibleNames.filter((name: string) => selectedRecordNames.has(name)).length
  const allMatching = selectAllMatching && selectedRecordNames.size > 0
  const setPageSelection = (checked: boolean) => {
    setSelectAllMatching(false)
    setSelectedRecordNames((current) => {
      const next = new Set(current)
      visibleNames.forEach((name: string) => checked ? next.add(name) : next.delete(name))
      return next
    })
  }
  const toggleRecordSelection = (name: string, checked: boolean) => {
    setSelectAllMatching(false)
    setSelectedRecordNames((current) => {
      const next = new Set(current)
      checked ? next.add(name) : next.delete(name)
      return next
    })
  }
  const exportSelectedRows = () => {
    const csvValue = (value: unknown) => `"${String(value ?? '').replace(/"/g, '""')}"`
    const lines = [allColumns.map((column: string) => csvValue(displayColumnLabel(column))).join(','), ...selectedVisibleRows.map((row: Record<string, any>) => allColumns.map((column: string) => csvValue(row[column])).join(','))]
    const url = URL.createObjectURL(new Blob([lines.join('\r\n')], { type: 'text/csv;charset=utf-8' }))
    const anchor = document.createElement('a')
    anchor.href = url
    anchor.download = `${doctype.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-records.csv`
    anchor.click()
    URL.revokeObjectURL(url)
  }
  const duplicateSelectedRows = async () => {
    if (!canCreate || selectedVisibleRows.length === 0 || bulkActionBusy) return
    setBulkActionBusy(true)
    try {
      for (const row of selectedVisibleRows) {
        const payload = Object.fromEntries(schemaFields
          .filter((field) => field.fieldtype !== 'Table' && !field.read_only && !field.computed && row[field.fieldname] !== undefined)
          .map((field) => [field.fieldname, row[field.fieldname]]))
        await createDocument(doctype, payload)
      }
      setSelectedRecordNames(new Set())
      setQuickEntryMessage(`${selectedVisibleRows.length} record${selectedVisibleRows.length === 1 ? '' : 's'} duplicated.`)
      await invalidateRecords()
    } catch (error) {
      await invalidateRecords()
      setQuickEntryMessage(error instanceof Error ? error.message : 'Could not duplicate the selected records.')
    } finally {
      setBulkActionBusy(false)
    }
  }
  const deleteSelectedRows = async () => {
    if (!canDelete || selectedVisibleRows.length === 0 || bulkActionBusy) return
    setBulkActionBusy(true)
    let deleted = 0
    try {
      for (const row of selectedVisibleRows) {
        await deleteDocument(doctype, String(row.name))
        deleted++
      }
      setSelectedRecordNames(new Set())
      setBulkDeleteOpen(false)
      setQuickEntryMessage(`${deleted} record${deleted === 1 ? '' : 's'} deleted.`)
      await invalidateRecords()
    } catch (error) {
      setQuickEntryMessage(deleted ? `${deleted} records deleted. ${error instanceof Error ? error.message : 'The next delete failed.'}` : error instanceof Error ? error.message : 'Could not delete the selected records.')
      await invalidateRecords()
    } finally {
      setBulkActionBusy(false)
    }
  }
  // The choice the bulk menu offers: the workflow state when the record type has a workflow (only the
  // states every selected row may reach through an unconditional transition), else the first editable Select column.
  const bulkFieldChoice = (): BulkFieldChoice | null => {
    if (!canEdit || selectedVisibleRows.length === 0) return null
    if (workflow) {
      const stateField = workflow.state_field || 'status'
      const reachable = (target: string) => selectedVisibleRows.every((row: Record<string, unknown>) => (workflow.transitions ?? []).some((transition) => transition.from === String(row[stateField]) && transition.to === target && transitionMayRun(transition.allowed, userRoles) && !transition.condition && !transition.require_fields?.length))
      const options = workflow.states.map((state) => state.state).filter(reachable).map((state) => ({ text: `Mark ${state.toLowerCase()}`, value: state }))
      return { label: 'Change status', field: stateField, options }
    }
    const select = allColumns.map((column: string) => fieldByName.get(column)).find((field) => field?.fieldtype === 'Select' && !field.read_only && !field.computed)
    if (!select) return null
    const options = (select.options || '').split('\n').map((option) => option.trim()).filter(Boolean).map((option) => ({ text: `Move to ${option.toLowerCase()}`, value: option }))
    return { label: `Change ${select.label.toLowerCase()}`, field: select.fieldname, options }
  }
  const changeSelectedRows = async (field: string, value: string) => {
    if (!canEdit || selectedVisibleRows.length === 0 || bulkActionBusy) return
    setBulkActionBusy(true)
    setInlineUndo(null)
    const changed: BulkUndoEntry[] = []
    const failed: string[] = []
    let firstError = ''
    try {
      for (const row of selectedVisibleRows) {
        const rowName = String(row.name)
        try {
          const saved = await updateDocument(doctype, rowName, { [field]: value, _version: inlineVersions[rowName] || String(row._version || '') })
          if (typeof saved._version === 'string') setInlineVersions((current) => ({ ...current, [rowName]: saved._version }))
          changed.push({ rowName, field, previous: row[field], version: typeof saved._version === 'string' ? saved._version : '' })
        } catch (error) {
          if (!firstError) firstError = error instanceof Error ? error.message : 'Could not change this record.'
          failed.push(rowName)
        }
      }
      setSelectedRecordNames(new Set(failed))
      await invalidateRecords()
      if (failed.length) setQuickEntryMessage(`${failed.length} could not be changed. ${firstError}`)
      else if (changed.length) toast.show({ message: `${bulkChangeSummary(changed.length, doctype, `moved to ${value}`, changed[0]?.rowName)}.`, undo: () => void undoBulkChange(changed) })
    } finally {
      setBulkActionBusy(false)
    }
  }
  // Undo runs from the toast, with the entries captured when the change ran (the toast outlives the render).
  const undoBulkChange = async (entries: BulkUndoEntry[]) => {
    if (bulkActionBusy) return
    setBulkActionBusy(true)
    try {
      for (const entry of entries) await updateDocument(doctype, entry.rowName, { [entry.field]: entry.previous, _version: entry.version })
      toast.show({ message: `Undone: ${bulkChangeSummary(entries.length, doctype, 'changed back')}.` })
    } catch (error) {
      toast.show({ message: error instanceof Error ? error.message : 'Could not undo the bulk change.' })
    } finally {
      await invalidateRecords()
      setBulkActionBusy(false)
    }
  }
  const savedFilterChip = (route: string, label: string, count?: number) => (
    <Chip key={route || 'all'} pressed={savedViews?.selectedRoute === route} count={count} className="@max-[760px]/ws:min-h-11" onClick={() => savedViews?.onSelect(route)}>
      {label}
    </Chip>
  )
  const displayValue = (row: Record<string, any>, column: string) => {
    if (userFields.includes(column) && row[column] != null && row[column] !== '') {
      return userLabels.get(String(row[column])) || 'Loading user…'
    }
    const linkField = linkFields.find((field) => field.fieldname === column)
    if (linkField && row[column] != null && row[column] !== '') {
      return linkLabels.get(linkField.options)?.get(String(row[column])) || String(row[column])
    }
    const field = fieldByName.get(column)
    if (column === titleField && (row[column] == null || row[column] === '')) {
      return resolveRecordTableTitleValue(row, titleField, schemaFields, doctype, currency)
    }
    if (field?.fieldtype === 'Table') {
      const rowIndex = pageRows.findIndex((candidate) => candidate.name === row.name)
      const tableIndex = tableFields.findIndex((candidate) => candidate.fieldname === column)
      const detail = tableDetails[rowIndex]
      const childSchema = tableFieldSchemas[tableIndex]?.data?.doctype
      if (detail?.isPending || !childSchema) return <span className="text-muted-foreground">Loading items…</span>
      if (detail.isError) return <span className="text-muted-foreground">Items unavailable</span>
      const childRows = Array.isArray(detail.data?.[column]) ? detail.data[column] : []
      if (childRows.length === 0) return <span className="text-muted-foreground">No items</span>
      const lines = summarizeRecordTableChildren(childRows, childSchema, (target, name) => linkLabels.get(target)?.get(name), currency)
      return <div className="max-w-sm whitespace-normal text-sm leading-5">
        {lines.slice(0, 2).map((line, index) => <div key={`${index}:${line}`} className="truncate">{line}</div>)}
        {lines.length > 2 && <div className="text-xs text-muted-foreground">+{lines.length - 2} more</div>}
      </div>
    }
    if (field?.fieldtype === 'Date' || field?.fieldtype === 'Datetime') return formatTableDate(row[column], field.fieldtype)
    return formatRecordValue(row[column], field, currency, currencyPrecision)
  }
  // Table cell body: status as a tone Badge, empty as a dash, links underlined, read-only values quieter.
  const cellContent = (row: Record<string, unknown>, col: string) => {
    const field = fieldByName.get(col)
    if (col === (workflow?.state_field || 'status') && row[col] != null && row[col] !== '') {
      const docStatus = typeof row.doc_status === 'number' ? row.doc_status : undefined
      return <Badge tone={statusTone(row[col], { workflow: workflow, docStatus })}>{String(row[col])}</Badge>
    }
    const text = displayValue(row, col)
    if (text === '—') return <span className="text-ws-ink-3">—</span>
    // TODO(design-data): numeric tone from config (the design colours an amount owed amber)
    const link = field?.fieldtype === 'Link' ? 'underline underline-offset-[3px] decoration-ws-line-strong' : ''
    const quiet = (field?.read_only || field?.computed) && col !== titleField ? 'text-ws-ink-2' : ''
    return <span className={`block min-w-0 truncate ${col === titleField ? 'font-semibold' : ''} ${link} ${quiet}`}>{text}</span>
  }
  const displayColumnLabel = (column: string) => fieldByName.get(column)?.label || formatColumnLabel(column)
  const canInlineEdit = (column: string) => {
    const field = fieldByName.get(column)
    if (!canEdit || inlineSaving || inlineConflict || !field || field.read_only || field.computed) return false
    if (!['Data', 'Int', 'Float', 'Currency', 'Percent', 'Date', 'Datetime', 'Time', 'Select', 'Check', 'Link'].includes(field.fieldtype)) return false
    const workflowState = workflow?.state_field || 'status'
    return !(workflow && field.fieldname === workflowState)
  }
  const saveInlineCell = async (chosen?: string) => {
    if (!editingCell || inlineSaving) return
    const { row, field: fieldname, version } = editingCell
    const value = chosen ?? editingCell.value
    const field = fieldByName.get(fieldname)
    const previous = row[fieldname]
    const nextValue = quickEntryValue(fieldname, value)
    setEditingCell(null)
    setInlineError(null)
    const unchanged = field?.fieldtype === 'Check'
      ? isCheckedValue(previous) === Boolean(nextValue)
      : field?.fieldtype === 'Datetime'
        ? Number.isFinite(Date.parse(String(previous))) && Number.isFinite(Date.parse(String(nextValue))) && Math.floor(Date.parse(String(previous)) / 1000) === Math.floor(Date.parse(String(nextValue)) / 1000)
        : String(previous ?? '') === String(nextValue ?? '')
    if (unchanged) return
    setInlineSaving(true)
    try {
      const saved = await updateDocument(doctype, String(row.name), {
        [fieldname]: nextValue,
        _version: version,
      })
      if (typeof saved._version === 'string') setInlineVersions((current) => ({ ...current, [String(row.name)]: saved._version }))
      setInlineUndo(typeof saved._version === 'string' ? { rowName: String(row.name), field: fieldname, previous, version: saved._version } : null)
      await invalidateRecords()
      setQuickEntryMessage(`${field?.label || 'Cell'} saved.`)
    } catch (error) {
      await invalidateRecords()
      if (isVersionConflict(error)) {
        try {
          const latest = await fetchDocument(doctype, String(row.name))
          if (typeof latest._version === 'string') setInlineVersions((current) => ({ ...current, [String(row.name)]: latest._version }))
          const conflictResolution = classifyInlineCellConflict(previous, nextValue, latest[fieldname])
          if (conflictResolution === 'already_saved') {
            await invalidateRecords()
            setQuickEntryMessage(`${field?.label || 'Cell'} already has your value.`)
            return
          }
          if (conflictResolution === 'retry_latest' && typeof latest._version === 'string') {
            try {
              const saved = await updateDocument(doctype, String(row.name), { [fieldname]: nextValue, _version: latest._version })
              if (typeof saved._version === 'string') setInlineVersions((current) => ({ ...current, [String(row.name)]: saved._version }))
              await invalidateRecords()
              setQuickEntryMessage(`${field?.label || 'Cell'} saved. Other changes were kept.`)
              return
            } catch (retryError) {
              if (!isVersionConflict(retryError)) {
                setQuickEntryMessage(retryError instanceof Error ? retryError.message : 'Could not save this cell. Please try again.')
                return
              }
              const newest = await fetchDocument(doctype, String(row.name))
              if (typeof newest._version === 'string') setInlineVersions((current) => ({ ...current, [String(row.name)]: newest._version }))
              setInlineConflict({
                rowName: String(row.name),
                rowLabel: resolveRecordTableTitleValue(row, titleField, schemaFields, doctype, currency),
                field: fieldname,
                mine: nextValue,
                latest: newest as Record<string, any>,
              })
              setQuickEntryMessage('This cell changed again before it could be saved. Choose which value to keep.')
              return
            }
          }
          setInlineConflict({
            rowName: String(row.name),
            rowLabel: resolveRecordTableTitleValue(row, titleField, schemaFields, doctype, currency),
            field: fieldname,
            mine: nextValue,
            latest: latest as Record<string, any>,
          })
          setQuickEntryMessage('')
        } catch {
          setQuickEntryMessage('This record changed while you were editing. We could not load the latest value; refresh the table before trying again.')
        }
      } else {
        const message = error instanceof Error ? error.message : 'Could not save this cell. Reload the latest value and try again.'
        setQuickEntryMessage(message)
        setInlineError({ rowName: String(row.name), field: fieldname, message })
      }
    } finally {
      setInlineSaving(false)
    }
  }
  const undoInlineSave = async () => {
    if (!inlineUndo || inlineSaving) return
    setInlineSaving(true)
    try {
      const saved = await updateDocument(doctype, inlineUndo.rowName, { [inlineUndo.field]: inlineUndo.previous, _version: inlineUndo.version })
      if (typeof saved._version === 'string') setInlineVersions((current) => ({ ...current, [inlineUndo.rowName]: saved._version }))
      setInlineUndo(null)
      await invalidateRecords()
      setQuickEntryMessage('Last cell edit undone.')
    } catch (error) {
      await invalidateRecords()
      setQuickEntryMessage(error instanceof Error ? error.message : 'Could not undo the last cell edit.')
    } finally {
      setInlineSaving(false)
    }
  }
  const beginInlineEdit = (row: Record<string, any>, fieldname: string, initialCharacter?: string) => {
    const field = fieldByName.get(fieldname)
    if (!field || !canInlineEdit(fieldname)) return
    cancelInlineBlurRef.current = null
    setSelectedCell({ rowName: String(row.name), field: fieldname })
    setEditingCell({
      row,
      field: fieldname,
      value: initialCharacter ?? inlineCellValue(field, row[fieldname]),
      version: inlineVersions[String(row.name)] || String(row._version || ''),
    })
  }
  const focusGridCell = (rowName: string, fieldname: string, key: string) => {
    const cells = [...(tableScrollRef.current?.querySelectorAll<HTMLElement>('[data-grid-cell="true"]') || [])]
    const currentIndex = cells.findIndex((cell) => cell.dataset.rowName === rowName && cell.dataset.fieldName === fieldname)
    if (currentIndex < 0) return
    const columnsCount = shownColumns.filter((column) => canInlineEdit(column)).length
    const nextIndex = key === 'ArrowRight' ? Math.min(cells.length - 1, currentIndex + 1)
      : key === 'ArrowLeft' ? Math.max(0, currentIndex - 1)
        : key === 'ArrowDown' ? Math.min(cells.length - 1, currentIndex + columnsCount)
          : Math.max(0, currentIndex - columnsCount)
    cells[nextIndex]?.focus()
  }
  const resolveInlineConflict = async (choice: 'mine' | 'latest') => {
    if (!inlineConflict || inlineSaving) return
    const conflict = inlineConflict
    const field = fieldByName.get(conflict.field)
    if (choice === 'latest') {
      setInlineConflict(null)
      setQuickEntryMessage('Latest saved value kept.')
      await invalidateRecords()
      return
    }
    const version = typeof conflict.latest._version === 'string' ? conflict.latest._version : ''
    if (!version) {
      setQuickEntryMessage('Could not confirm the latest version. Refresh the table before trying again.')
      return
    }
    setInlineSaving(true)
    try {
      const saved = await updateDocument(doctype, conflict.rowName, { [conflict.field]: conflict.mine, _version: version })
      if (typeof saved._version === 'string') setInlineVersions((current) => ({ ...current, [conflict.rowName]: saved._version }))
      setInlineConflict(null)
      setQuickEntryMessage(`${field?.label || 'Cell'} saved with your value.`)
      await invalidateRecords()
    } catch (error) {
      if (isVersionConflict(error)) {
        try {
          const latest = await fetchDocument(doctype, conflict.rowName)
          if (typeof latest._version === 'string') setInlineVersions((current) => ({ ...current, [conflict.rowName]: latest._version }))
          setInlineConflict({ ...conflict, latest: latest as Record<string, any> })
          setQuickEntryMessage('The record changed again. Review the latest value before saving.')
        } catch {
          setQuickEntryMessage('The record changed again and its latest value could not be loaded. Refresh before retrying.')
        }
      } else {
        setQuickEntryMessage(error instanceof Error ? error.message : 'Could not save this cell. Please try again.')
      }
      await invalidateRecords()
    } finally {
      setInlineSaving(false)
    }
  }
  const updateQuickEntryCell = (rowIndex: number, fieldname: string, value: unknown) => {
    setQuickEntryRows((current) => current.map((row, index) => index === rowIndex ? { ...row, [fieldname]: value } : row))
    setQuickEntryMessage('')
  }
  const appendQuickEntryRow = () => {
    const nextRowIndex = quickEntryRows.length
    setQuickEntryRows((current) => [...current, blankDateDefaults(quickEntryFields)])
    setQuickEntryMessage('')
    window.requestAnimationFrame(() => window.requestAnimationFrame(() => {
      quickEntryRefs.current[nextRowIndex * quickEntryFields.length]?.focus()
    }))
  }
  const invalidateRecords = async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ['resource', doctype] }),
      queryClient.invalidateQueries({ queryKey: ['manifest-resource'] }),
    ])
  }
  const quickEntryValue = (fieldname: string, value: unknown) => {
    const field = fieldByName.get(fieldname)
    if (field?.fieldtype === 'Check') return isCheckedValue(value)
    if (value === '' || value == null) return value
    if (['Int', 'Float', 'Currency', 'Percent'].includes(field?.fieldtype || '')) return Number(value)
    if (field?.fieldtype === 'Datetime') {
      const parsed = new Date(String(value))
      return Number.isNaN(parsed.getTime()) ? value : parsed.toISOString()
    }
    return value
  }
  const saveQuickEntry = async () => {
    const rows = quickEntryRows.filter((row) => Object.values(row).some((value) => value !== '' && value != null && value !== false))
    if (rows.length === 0) {
      setQuickEntryMessage('Enter a value to add a record.')
      return
    }
    const missing = rows.flatMap((row, index) => requiredFields.filter((field) => row[field.fieldname] === '' || row[field.fieldname] == null).map((field) => `Row ${index + 1}: ${field.label} is required.`))
    if (missing.length) {
      setQuickEntryMessage(missing.slice(0, 3).join(' '))
      return
    }
    setQuickEntrySaving(true)
    setQuickEntryMessage('')
    let createdCount = 0
    try {
      for (const row of rows) {
        const payload = Object.fromEntries(Object.entries(row).map(([fieldname, value]) => [fieldname, quickEntryValue(fieldname, value)]))
        await createDocument(doctype, payload)
        createdCount += 1
      }
      await invalidateRecords()
      setQuickEntryRows([blankDateDefaults(quickEntryFields)])
      setQuickEntryMessage(`${createdCount} ${createdCount === 1 ? 'record' : 'records'} added.`)
      if (createdCount > 1) {
        setQuickEntryOpen(false)
        window.requestAnimationFrame(() => tableScrollRef.current?.querySelector<HTMLElement>('[data-slot="table-container"]')?.scrollTo({ left: 0, behavior: 'smooth' }))
      }
    } catch (error) {
      await invalidateRecords()
      setQuickEntryRows(rows.slice(createdCount).length ? rows.slice(createdCount) : [blankDateDefaults(quickEntryFields)])
      setQuickEntryMessage(createdCount
        ? `${createdCount} row${createdCount === 1 ? '' : 's'} added. The next row failed: ${error instanceof Error ? error.message : 'Please check the values.'}`
        : error instanceof Error ? error.message : 'Could not add this record. Check the values and try again.')
    } finally {
      setQuickEntrySaving(false)
    }
  }
  const cancelQuickEntry = () => { setQuickEntryOpen(false); setQuickEntryRows([blankDateDefaults(quickEntryFields)]); setQuickEntryMessage('') }
  const handleQuickEntryKeyDown = (event: React.KeyboardEvent<HTMLInputElement | HTMLSelectElement>, rowIndex: number, fieldIndex: number) => {
    if (event.key === 'Escape') { event.preventDefault(); cancelQuickEntry(); return }
    const action = quickEntryKeyboardAction(event.key, event.shiftKey, rowIndex, quickEntryRows.length, fieldIndex, quickEntryFields.length)
    if (!action) return
    const rowStart = rowIndex * quickEntryFields.length
    if (action === 'next_cell') {
      event.preventDefault()
      quickEntryRefs.current[rowStart + fieldIndex + (event.shiftKey ? -1 : 1)]?.focus()
    } else if (action === 'previous_row') {
      event.preventDefault()
      quickEntryRefs.current[rowIndex * quickEntryFields.length - 1]?.focus()
    } else if (action === 'next_row') {
      event.preventDefault()
      quickEntryRefs.current[(rowIndex + 1) * quickEntryFields.length]?.focus()
    } else if (action === 'append_row') {
      event.preventDefault()
      appendQuickEntryRow()
    } else if (action === 'save') {
      event.preventDefault()
      void saveQuickEntry()
    }
  }
  const handleQuickEntryPaste = (event: React.ClipboardEvent<HTMLInputElement | HTMLSelectElement>, rowIndex: number, fieldIndex: number) => {
    const text = event.clipboardData.getData('text/plain')
    if (!text.includes('\t') && !text.includes('\n')) return
    event.preventDefault()
    const pastedRows = text.replace(/\r/g, '').split('\n').filter((line) => line.length > 0).map((line) => line.split('\t'))
    if (!pastedRows.length) return
    const nextRows = [...quickEntryRows]
    pastedRows.forEach((values, pastedIndex) => {
      const targetIndex = rowIndex + pastedIndex
      const nextRow = { ...(nextRows[targetIndex] || {}) }
      values.forEach((value, offset) => {
        const field = quickEntryFields[fieldIndex + offset]
        if (field) nextRow[field.fieldname] = value
      })
      nextRows[targetIndex] = nextRow
    })
    setQuickEntryRows(nextRows)
    setQuickEntryMessage(`${pastedRows.length} pasted ${pastedRows.length === 1 ? 'row' : 'rows'} ready to add.`)
  }
  const bulkChoice = bulkFieldChoice()
  const selecting = selectedRecordNames.size > 0
  const bulkActions: BulkAction[] = [
    ...(bulkChoice && bulkChoice.options.length > 0 ? [{ id: 'change', label: bulkChoice.label, menu: bulkChoice.options.map((option) => ({ label: option.text, onSelect: () => void changeSelectedRows(bulkChoice.field, option.value) })) }] : []),
    ...(canCreate ? [{ id: 'duplicate', label: 'Duplicate', onSelect: () => void duplicateSelectedRows() }] : []),
    { id: 'export', label: 'Export', onSelect: exportSelectedRows },
    ...(canDelete ? [{ id: 'delete', label: `Delete ${selectedRecordNames.size} ${recordNoun(doctype, selectedRecordNames.size)}`, danger: true, onSelect: () => setBulkDeleteOpen(true) }] : []),
  ]
  // A card per visible row: the title opens the record, the facts and amount follow the columns chooser.
  const cardFields = cardLayout(columns, (column) => fieldByName.get(column)?.fieldtype, titleField, statusColumn)
  const cardModels: RecordCardModel[] = cardsShown ? visibleRows.map((row: Record<string, unknown>) => {
    const title = resolveRecordTableTitleValue(row, titleField, schemaFields, doctype, currency)
    const status = statusColumn && row[statusColumn] != null && row[statusColumn] !== ''
      ? <Badge tone={statusTone(row[statusColumn], { workflow: workflow, docStatus: typeof row.doc_status === 'number' ? row.doc_status : undefined })}>{String(row[statusColumn])}</Badge>
      : undefined
    return {
      name: String(row.name),
      title,
      initials: cardInitials(title),
      facts: cardFields.facts.map((column) => displayValue(row, column)),
      amount: cardFields.amount ? displayValue(row, cardFields.amount) : undefined,
      badge: status,
    }
  }) : []
  const searchTerm = (props.searchValue || '').trim()
  const recordsLabel = humanizeIdentifier(doctype).toLowerCase()
  const builderFiltered = filterState ? activeFilterRules(filterState).length > 0 : false
  const savedViewFiltered = Boolean(savedViews?.selectedRoute)
  // TODO(design-data): the list API does not say which fields search matches; the design's "Search looks in {fields}" line needs them.
  // Edit in the row starts the first column the person can edit in place.
  const editColumn = shownColumns.find((column: string) => canInlineEdit(column))
  const rowActions: RecordTableRowActions = {
    openRecord,
    toggleSelection: toggleRecordSelection,
    focusRow: setFocusedRow,
    selectCell: (rowName, field) => setSelectedCell({ rowName, field }),
    beginEdit: beginInlineEdit,
    moveCell: focusGridCell,
    undoSave: () => void undoInlineSave(),
    changeEdit: (value) => setEditingCell((current) => current ? { ...current, value } : current),
    saveEdit: (chosen) => void saveInlineCell(chosen),
    cancelEdit: (editKey) => {
      if (editKey) cancelInlineBlurRef.current = editKey
      setEditingCell(null)
    },
    blurEdit: (editKey) => {
      if (cancelInlineBlurRef.current === editKey) {
        cancelInlineBlurRef.current = null
        return
      }
      void saveInlineCell()
    },
  }
  const emptyRecords = searchTerm ? <EmptyState icon={<DesignIcon name="table" size={32} />} title={`Nothing matches “${searchTerm}”`} text="Clear the search to see everything.">
      <Button type="button" variant="secondary" onClick={() => props.onAction('search', { value: '' })}>Clear search</Button>
      <Kbd keys="Esc" />
    </EmptyState>
    : savedViewFiltered || builderFiltered ? <EmptyState icon={<DesignIcon name="table" size={32} />} title={`No ${recordNoun(doctype, 2)} match these filters`} text="Clear it to see everything.">
      {/* TODO(design-data): the design's hint names the applied filter ("Owes is more than KES 900,000. Try a smaller amount."); the list has no sentence for it here yet. */}
      <Button type="button" variant="secondary" onClick={() => { if (savedViews?.selectedRoute) savedViews.onSelect(''); if (builderFiltered && filterState) setFilterState(doctype, { ...filterState, rules: [] }) }}>Clear filters</Button>
    </EmptyState>
    : <EmptyState icon={<DesignIcon name="table" size={32} />} title={`No ${recordsLabel} yet`} text="Records you add show here as a grid you can sort, filter and edit in place.">
      {canCreate && <Button type="button" {...preloadRecordFormProps(doctype)} onClick={() => requestRecordCreate(doctype)}><DesignIcon name="plus" size={14} />New {recordsLabel}</Button>}
    </EmptyState>
  return (
    <section className="undakit-record-table min-w-0" data-phone-table={fullTablePhone ? '' : undefined}>
      <div className={cn('relative flex flex-wrap items-center gap-2 py-3 min-h-[60px]', selecting && '@max-[760px]/ws:min-h-0 @max-[760px]/ws:py-0')}>
        {compactTable && <h3 className="shrink-0 whitespace-nowrap text-base font-semibold tracking-tight text-foreground">{tableTitle}</h3>}
        <div className={cn('flex min-w-0 flex-1 flex-wrap items-center gap-2 transition-opacity duration-[160ms] ease-[cubic-bezier(.23,1,.32,1)] motion-reduce:transition-none', selecting && 'pointer-events-none opacity-0 @max-[760px]/ws:hidden')} aria-hidden={selecting || undefined} inert={selecting || undefined}>
            {!compactTable && <label className="relative flex-[0_1_260px] min-w-[180px] @max-[760px]/ws:flex-[1_1_100%]">
              <span className="sr-only">Search {tableTitle}</span>
              <Input
                ref={searchRef}
                search
                variant="toolbar"
                inputClassName="@max-[760px]/ws:h-11 @max-[760px]/ws:text-base"
                maxLength={128}
                placeholder="Search"
                aria-keyshortcuts="/"
                value={props.searchValue || ''}
                onChange={(event) => props.onAction('search', { value: event.target.value })}
              />
              <Kbd keys="/" className="absolute right-2 top-2 hidden @min-[761px]/ws:inline-flex touch:hidden" />
            </label>}
            {!compactTable && narrowList && <span className="basis-full" aria-hidden="true" />}
            {!compactTable && <div className="contents @max-[760px]/ws:ws-scroll-row @max-[760px]/ws:flex @max-[760px]/ws:min-w-0 @max-[760px]/ws:flex-1 @max-[760px]/ws:basis-0 @max-[760px]/ws:flex-nowrap @max-[760px]/ws:gap-1 @max-[760px]/ws:overflow-x-auto @max-[760px]/ws:-ml-4 @max-[760px]/ws:py-0.5 @max-[760px]/ws:pl-4 @max-[760px]/ws:pr-2 @max-[760px]/ws:[mask-image:linear-gradient(90deg,#000_85%,transparent)] @max-[760px]/ws:[-webkit-mask-image:linear-gradient(90deg,#000_85%,transparent)] @max-[760px]/ws:[&>*]:shrink-0">
            {savedViews && <div role="group" aria-label="Saved filters" className="flex flex-wrap gap-1 @max-[760px]/ws:contents">
              {savedFilterChip('', 'All', total)}
              {savedViews.views.map((view) => savedFilterChip(view.route, view.label))}
            </div>}
            <div className="contents">
              <RecordFilterBuilder doctype={doctype} title={tableTitle} fields={filterFields} />
            </div>
          </div>}
            <span className="flex-1 @max-[760px]/ws:hidden" />
            {!compactTable && <RecordSortPanel levels={sortLevels} fields={sortableFields} onChange={changeSort} />}
            {!compactTable && <>
              {narrowList && <span className="basis-full" aria-hidden="true" />}
              <RecordColumnsChooser columns={allColumns} hidden={hiddenColumns} titleField={titleField} labelOf={displayColumnLabel} shownCount={columns.length} onChange={(state) => setColumnState(doctype, state)} />
            </>}
            {!compactTable && <SegmentedControl label="Row density" className="@max-[760px]/ws:hidden" value={density} onChange={setDensity} options={[{ value: 'comfortable', label: <DesignIcon name="rowsComfortable" size={16} />, ariaLabel: 'Comfortable' }, { value: 'compact', label: <DesignIcon name="rowsCompact" size={16} />, ariaLabel: 'Compact' }]} />}
        </div>
        {selecting && <RecordBulkBar count={selectedRecordNames.size} actions={bulkActions} busy={bulkActionBusy} onClear={() => setSelectedRecordNames(new Set())} note={allMatching ? <span className="text-xs text-ws-ink-3">Actions apply to this page only.</span> : undefined} />}
        <div className="ml-auto flex items-center gap-2 empty:hidden">
          {(inlineSaving || quickEntryMessage.endsWith('saved.')) && <span className="text-xs text-ws-ink-3" role="status" aria-live="polite">{inlineSaving ? 'Saving…' : 'Saved'}</span>}
          {inlineUndo && <Button type="button" size="sm" variant="ghost" className="h-8 px-2 text-xs" disabled={inlineSaving} onClick={() => void undoInlineSave()}>Undo</Button>}
        </div>
      </div>
      {!compactTable && visibleNames.length > 0 && selectedVisibleCount === visibleNames.length && total > visibleNames.length && (
        <RecordSelectAllBar
          pageCount={visibleNames.length}
          total={total}
          noun={recordTypePlural(doctype).toLowerCase()}
          allMatching={allMatching}
          onSelectAll={() => setSelectAllMatching(true)}
          onClear={() => { setSelectedRecordNames(new Set()); setSelectAllMatching(false) }}
        />
      )}
      {calendarShown && calendarField && workflow && <RecordCalendar
        doctype={doctype}
        workflow={workflow}
        dateField={calendarField}
        list={{ filters: filterState ? serverFilters(filterState) : [], search: props.searchValue || '' }}
        titleOf={(row) => resolveRecordTableTitleValue(row, titleField, schemaFields, doctype, currency)}
        canEdit={canEdit}
        onOpen={openRecord}
        onCreate={(place) => recordRoute?.startCreate?.(valueOf(undefined, calendarField.fieldtype, place))}
        onChanged={() => void invalidateRecords()}
      />}
      {!hasRows && !quickEntryOpen && !calendarShown && (compactTable ? <div className="mb-3 rounded-lg border border-dashed p-5 text-center" role="status">
        <p className="text-sm font-medium">No recent records yet</p>
        <p className="mt-1 text-sm text-muted-foreground">Records will appear here after they are added.</p>
      </div> : emptyRecords)}
      {cardsShown && hasRows && <div ref={tableScrollRef} onKeyDown={moveKeyboardRow}>
        <RecordCardGrid
          cards={cardModels}
          selected={selectedRecordNames}
          openName={openRecordName}
          focusedIndex={keyboardRow}
          onOpen={openRecord}
          onToggle={toggleRecordSelection}
          onFocusCard={setFocusedRow}
        />
      </div>}
      {boardShown && hasRows && workflow && <RecordBoard
        doctype={doctype}
        workflow={workflow}
        fields={schemaFields}
        rows={visibleRows}
        titleOf={(row) => resolveRecordTableTitleValue(row, titleField, schemaFields, doctype, currency)}
        facts={cardFields.facts}
        amountField={cardFields.amount}
        displayValue={(row, column) => displayValue(row, column)}
        canEdit={canEdit}
        roles={userRoles}
        onOpen={openRecord}
        onChanged={() => void invalidateRecords()}
      />}
      {/* TODO(design-data): totals row under the table for computed money columns; no config flag marks totals yet. */}
      {!cardsShown && !boardShown && !calendarShown && (hasRows || quickEntryOpen || compactTable) && <div ref={tableScrollRef} onKeyDown={moveKeyboardRow} className="relative hidden overflow-auto rounded-ws-card border border-ws-line bg-ws-paper [scrollbar-width:none] [&::-webkit-scrollbar]:hidden [&_thead_th:first-child]:rounded-tl-[11px] [&_thead_th:last-child]:rounded-tr-[11px] @min-[761px]/ws:block [[data-phone-table]_&]:block">
        {/* One focus bar for the whole table: it glides to the keyboard row (120 ms, none with reduced motion). */}
        {!quickEntryOpen && hasRows && <div aria-hidden="true" data-focus-bar="" className="pointer-events-none absolute left-0 top-0 h-[var(--ws-row-h)] w-[3px] bg-ws-accent transition-transform duration-[120ms] ease-out motion-reduce:transition-none" style={{ transform: focusBarTransform(keyboardRow) }} />}
        <table aria-label={props.config.label || `${props.config.source_doctype || 'Records'} table`} className="w-full min-w-[760px] border-collapse text-sm tabular-nums text-ws-ink">
          <RecordTableHeader
            columns={shownColumns}
            fieldByName={fieldByName}
            labelOf={displayColumnLabel}
            headerId={headerId}
            sortLevels={sortLevels}
            allSelected={visibleNames.length > 0 && selectedVisibleCount === visibleNames.length}
            someSelected={selectedVisibleCount > 0 && selectedVisibleCount < visibleNames.length}
            onSelectAll={setPageSelection}
            onSort={(column, additive) => changeSort(nextSortLevels(sortLevels, column, additive))}
          />
          <tbody>
            {quickEntryOpen && quickEntryFields.length > 0 && quickEntryRows.map((entry, rowIndex) => (
              <React.Fragment key={`quick-entry-${rowIndex}`}>
                <tr data-quick-entry-row="true" className="h-12 bg-ws-sel">
                  <td className="w-16 pl-3 pr-0 text-ws-ink-3"><DesignIcon name="plus" size={16} /></td>
                  {shownColumns.map((column: string) => {
                    const field = fieldByName.get(column)
                    const fieldIndex = quickEntryFields.findIndex((candidate) => candidate.fieldname === column)
                    if (!field || fieldIndex < 0) return <td key={column} className="px-[var(--ws-cell-px)]" />
                    const numeric = ['Currency', 'Int', 'Float', 'Percent'].includes(field.fieldtype)
                    const inputProps = {
                      ref: (element: HTMLInputElement | HTMLSelectElement | null) => { quickEntryRefs.current[rowIndex * quickEntryFields.length + fieldIndex] = element },
                      'aria-label': `${field.label}${field.reqd ? ', required' : ''}`,
                      'aria-required': field.reqd,
                      onKeyDown: (event: React.KeyboardEvent<HTMLInputElement | HTMLSelectElement>) => handleQuickEntryKeyDown(event, rowIndex, fieldIndex),
                      onPaste: (event: React.ClipboardEvent<HTMLInputElement | HTMLSelectElement>) => handleQuickEntryPaste(event, rowIndex, fieldIndex),
                      className: `h-8 min-w-0 w-full rounded-md border-[1.5px] border-ws-line-control bg-ws-paper px-2 text-sm shadow-none ${numeric ? 'text-right tabular-nums' : ''}`,
                    }
                    const value = entry[field.fieldname] ?? ''
                    return <td key={column} headers={headerId(column)} className="px-[var(--ws-cell-px)] align-middle">
                      {field.fieldtype === 'Check' ? <span className="flex min-h-8 items-center"><Checkbox aria-label={`${field.label}${field.reqd ? ', required' : ''}`} aria-required={field.reqd} checked={Boolean(value)} onChange={(event) => updateQuickEntryCell(rowIndex, field.fieldname, event.target.checked)} /></span>
                        : field.fieldtype === 'Link' ? <LinkField
                          field={field}
                          value={value}
                          onChange={(_, nextValue) => updateQuickEntryCell(rowIndex, field.fieldname, nextValue)}
                          disabled={quickEntrySaving}
                          compact
                          hideLabel
                          onInputRef={(element) => { quickEntryRefs.current[rowIndex * quickEntryFields.length + fieldIndex] = element }}
                          onKeyDown={(event) => { if (event.key === 'Tab') handleQuickEntryKeyDown(event, rowIndex, fieldIndex) }}
                        />
                        : field.fieldtype === 'Select' || (field.fieldtype === 'Data' && field.options?.includes('\n')) ? <SelectField {...inputProps} ref={inputProps.ref as never} value={String(value)} onChange={(event) => updateQuickEntryCell(rowIndex, field.fieldname, event.target.value)}>
                          {!field.reqd && <option value="">None</option>}{(field.options || '').split('\n').map((option) => option.trim()).filter(Boolean).map((option) => <option key={option} value={option}>{option}</option>)}
                        </SelectField>
                        : field.fieldtype === 'Currency' ? <MoneyInput aria-label={inputProps['aria-label']} aria-required={field.reqd} inputRef={inputProps.ref} currency={currency} precision={resolvePrecision(field.precision, currencyPrecision)} value={value} disabled={quickEntrySaving} onValueChange={(next) => updateQuickEntryCell(rowIndex, field.fieldname, next ?? '')} onKeyDown={inputProps.onKeyDown} onPaste={inputProps.onPaste} />
                        : field.fieldtype === 'Date' || field.fieldtype === 'Datetime' ? <DatePicker id={`quick-${rowIndex}-${field.fieldname}`} label={field.label || field.fieldname} mode={field.fieldtype === 'Datetime' ? 'datetime' : 'date'} value={String(value)} compact disabled={quickEntrySaving} onChange={(next) => updateQuickEntryCell(rowIndex, field.fieldname, next)} />
                        : <Input {...inputProps} type={quickEntryInputType(field)} step={['Float', 'Currency', 'Percent'].includes(field.fieldtype) ? 'any' : undefined} value={String(value)} onChange={(event) => updateQuickEntryCell(rowIndex, field.fieldname, event.target.value)} />}
                    </td>
                  })}
                  <td />
                </tr>
                {rowIndex === quickEntryRows.length - 1 && <tr>
                  <td colSpan={shownColumns.length + 2} className="border-b border-ws-line bg-ws-sel pt-1.5 pb-2 pl-[52px] pr-3 text-xs text-ws-ink-3">Enter moves to the next field and saves from the last one. Tab moves between fields. Esc cancels.</td>
                </tr>}
              </React.Fragment>
            ))}
            {visibleRows.map((row: Record<string, unknown>, i: number) => (
              <RecordTableRow
                key={String(row.name || i)}
                row={row}
                index={i}
                columns={shownColumns}
                fieldByName={fieldByName}
                labelOf={displayColumnLabel}
                titleField={titleField}
                rowLabel={resolveRecordTableTitleValue(row, titleField, schemaFields, doctype, currency)}
                selected={selectedRecordNames.has(String(row.name))}
                open={openRecordName === String(row.name)}
                editing={editingCell}
                selectedCell={selectedCell}
                inlineError={inlineError}
                inlineSaving={inlineSaving}
                currency={currency}
                precisionOf={(field) => resolvePrecision(field.precision, currencyPrecision)}
                cellContent={cellContent}
                canInlineEdit={canInlineEdit}
                editColumn={editColumn}
                actions={rowActions}
              />
            ))}
          </tbody>
        </table>
      </div>}
      {quickEntryOpen && <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <Button type="button" size="sm" variant="outline" className="undakit-record-table-action" disabled={quickEntrySaving} onClick={appendQuickEntryRow}><DesignIcon name="plus" size={14} />Add another row</Button>
          <Button type="button" size="sm" variant="outline" className="undakit-record-table-action" disabled={quickEntrySaving} onClick={cancelQuickEntry}><DesignIcon name="close" size={14} />Cancel</Button>
          <Button type="button" size="sm" className="undakit-record-table-action" disabled={quickEntrySaving} onClick={() => void saveQuickEntry()}>{quickEntrySaving ? 'Saving…' : <><DesignIcon name="check" size={14} />Save row{quickEntryRows.length > 1 ? 's' : ''}</>}</Button>
        </div>
      </div>}
      {quickEntryMessage && <p className={`mt-2 text-xs ${quickEntryMessage.includes('failed') || quickEntryMessage.includes('required') || quickEntryMessage.includes('Could not') ? 'text-destructive' : 'text-muted-foreground'}`} role="status" aria-live="polite">{quickEntryMessage}</p>}
      {inlineConflict && (
        <section className="mt-3 rounded-lg border border-amber-500/40 bg-amber-500/5 p-4" role="alert" aria-label="Resolve a conflicting cell edit">
          <h4 className="text-sm font-semibold">{displayColumnLabel(inlineConflict.field)} changed in {inlineConflict.rowLabel}</h4>
          <p className="mt-1 text-sm text-muted-foreground">A newer value was saved first. Choose which value to keep.</p>
          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            <div className="rounded-md border bg-background p-3">
              <p className="text-xs text-muted-foreground">Your value</p>
              <p className="mt-1 break-words text-sm font-medium">{formatInlineConflictValue(inlineConflict.mine, fieldByName.get(inlineConflict.field), currency)}</p>
            </div>
            <div className="rounded-md border bg-background p-3">
              <p className="text-xs text-muted-foreground">Latest saved</p>
              <p className="mt-1 break-words text-sm font-medium">{formatInlineConflictValue(inlineConflict.latest[inlineConflict.field], fieldByName.get(inlineConflict.field), currency)}</p>
            </div>
          </div>
          <div className="mt-3 flex flex-wrap justify-end gap-2">
            <Button type="button" size="sm" variant="outline" disabled={inlineSaving} onClick={() => void resolveInlineConflict('latest')}>Keep latest</Button>
            <Button type="button" size="sm" disabled={inlineSaving} onClick={() => void resolveInlineConflict('mine')}>{inlineSaving ? 'Saving…' : 'Use my value'}</Button>
          </div>
        </section>
      )}
      {!cardsShown && <RecordPhoneList
        rows={visibleRows}
        label={`${props.config.label || props.config.source_doctype || 'Records'} list`}
        columns={phoneRow}
        displayValue={displayValue}
        badgeOf={phoneRowBadge}
        selected={selectedRecordNames}
        onOpen={openRecord}
        onToggle={toggleRecordSelection}
      />}
      {hasRows && touchPhone && !cardsShown && (
        <div className="flex justify-center pt-1">
          <button type="button" onClick={() => chooseFullTable(!fullTablePhone)} className="min-h-11 px-3 text-[13px] font-semibold text-ws-ink">
            {fullTablePhone ? 'Back to phone view' : 'Show full table'}
          </button>
        </div>
      )}
      <div className="flex flex-wrap items-center justify-between gap-2 px-0.5 pt-2.5 text-[13px] text-ws-ink-3">
        <div className="min-w-0 flex-1">
          {total > 0 && <RecordPaging page={page} pageSize={pageSize} shown={visibleRows.length} total={total} onPage={(nextPage) => props.onAction('page', { page: nextPage })} onPageSize={(size) => props.onAction('page_size', { pageSize: size })} />}
        </div>
        <span className="hidden flex-wrap items-center gap-1 @min-[761px]/ws:flex touch:!hidden">Double-click a cell to edit. <Kbd keys="↑" /><Kbd keys="↓" /> move, <Kbd keys="Enter" /> open, <Kbd keys="Space" /> select.</span>
      </div>
      <ConfirmDialog open={bulkDeleteOpen} onOpenChange={setBulkDeleteOpen} title={`Delete ${selectedVisibleRows.length} ${recordNoun(doctype, selectedVisibleRows.length)}?`} description="This permanently removes the selected records and cannot be undone." confirmLabel={bulkActionBusy ? 'Deleting…' : `Delete ${selectedVisibleRows.length} ${recordNoun(doctype, selectedVisibleRows.length)}`} loading={bulkActionBusy} onConfirm={deleteSelectedRows} />
      {(openRecordName || creatingRecord) && (
        <RecordPanel
          key={openRecordName ?? 'new-record'}
          doctype={doctype}
          name={openRecordName ?? ''}
          creating={creatingRecord}
          createDefaults={createDefaults}
          startEditing={startEditing}
          onCreated={(name) => setOpenRecordName(name, { replace: true })}
          index={openIndex}
          total={visibleRows.length}
          onPrevious={() => openRowAt(openIndex - 1)}
          onNext={() => openRowAt(openIndex + 1)}
          onClose={() => setOpenRecordName(null, { replace: true })}
        />
      )}
    </section>
  )
}

function formatColumnLabel(value: string): string {
  return value
    .replace(/_/g, ' ')
    .replace(/\b\w/g, (character) => character.toUpperCase())
    .replace(/\b(Id|Url|Api|Pdf|Html)\b/g, (word) => word.toUpperCase())
}

export function getRecordCardContent(row: Record<string, unknown>, bindings: Record<string, string> = {}, index = 0) {
  const titleField = bindings.title || 'name'
  const subtitleField = bindings.subtitle || ''
  const title = row[titleField] ?? row.title ?? row.name ?? `Record ${index + 1}`
  const subtitle = subtitleField && subtitleField !== titleField ? row[subtitleField] : undefined
  const preview = Object.entries(row).filter(([key, value]) => key !== 'name' && key !== titleField && key !== subtitleField && !key.startsWith('_') && (typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean') && value !== '').slice(0, 2)
  return { title: String(title), subtitle: subtitle == null ? '' : String(subtitle), preview }
}

function isVersionConflict(error: unknown): error is Error & { status: number } {
  return typeof error === 'object' && error !== null && 'status' in error && (error as { status?: unknown }).status === 409
}

function sameCellValue(left: unknown, right: unknown): boolean {
  return String(left ?? '') === String(right ?? '')
}

function formatInlineConflictValue(value: unknown, field?: Field, currency = 'KES'): string {
  if (value == null || value === '') return 'Empty'
  if (typeof value === 'object') return JSON.stringify(value)
  return formatRecordValue(value, field, currency)
}

function RecordForm(props: ViewComponentProps) {
  return (
    <DocumentForm
      doctype={props.config.source_doctype || ''}
      label={props.config.label}
      disabled={props.disabled}
      readonly={props.readonly}
      onCreated={(created) => props.onAction('created', { doctype: props.config.source_doctype, name: created.name, document: created })}
    />
  )
}

function RecordDetail(props: ViewComponentProps) {
  const { data, config } = props
  const doctype = String(config.source_doctype || '')
  const siteSettings = useSiteSettings()
  const currency = siteSettings.data?.currency || 'KES'
  const schemaQuery = useQuery({
    ...doctypeSchemaQuery(doctype),
    enabled: Boolean(doctype),
  })
  const record = Array.isArray(data?.data) ? data.data[0] : data?.data || data
  const systemFields = new Set(['name', 'owner', 'creation', 'modified', 'modified_by', 'doc_status', 'idx', 'parent', 'parentfield', 'parenttype'])
  const schemaFields = schemaQuery.data?.doctype.fields || []
  const fields: Array<[string, unknown, string]> = record && typeof record === 'object'
    ? schemaFields.filter((field) => !field.hidden && !systemFields.has(field.fieldname) && !['Section Break', 'Column Break', 'Heading', 'Table', 'Password', 'JSON'].includes(field.fieldtype) && Object.prototype.hasOwnProperty.call(record, field.fieldname)).map((field) => [field.fieldname, (record as Record<string, unknown>)[field.fieldname], field.label || formatColumnLabel(field.fieldname)])
    : []

  const formatValue = (value: unknown, field?: Field) => {
    if (value == null || value === '') return '—'
    if (Array.isArray(value)) return `${value.length} item${value.length === 1 ? '' : 's'}`
    if (typeof value === 'object') return Object.entries(value as Record<string, unknown>).slice(0, 3).map(([key, entry]) => `${key.replace(/_/g, ' ')}: ${entry ?? '—'}`).join(' · ')
    return formatRecordValue(value, field, currency)
  }

  return <div className="uk-card uk-card-default uk-card-body min-w-0"><h3 className="uk-card-title">Record preview</h3>
    {fields.length ? (
      <dl className="mt-3 divide-y text-sm">
        {fields.map(([key, value, label]) => (
          <div key={key} className="grid grid-cols-[minmax(120px,0.7fr)_1fr] gap-4 py-2">
            <dt className="text-muted-foreground">{label}</dt>
            <dd className="break-words font-medium">{formatDisplayDate(value, key) || formatValue(value, schemaFields.find((field) => field.fieldname === key))}</dd>
          </div>
        ))}
      </dl>
    ) : <p className="mt-2 text-sm text-muted-foreground">No record details to show yet.</p>}
  </div>
}

function RecordList(props: ViewComponentProps) {
  const { data, isLoading } = props
  if (isLoading) return <div className="p-4"><SkeletonRows label="records" rows={4} columns={2} /></div>
  if (!data?.data?.length) return <EmptyState framed={false} title="No records" />
  return <div className="uk-list uk-list-divider">{data.data.map((row: any, i: number) => (
    <div key={row.name || i} className="uk-padding-small uk-text-small focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring" role="button" tabIndex={0}
      onClick={() => props.onAction('select', { name: row.name, row })}
      onKeyDown={(event) => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); props.onAction('select', { name: row.name, row }) } }}>{row.name}</div>
  ))}</div>
}

function RecordCards(props: ViewComponentProps) {
  const { data, isLoading } = props
  const doctype = String(props.config.source_doctype || '')
  const schemaQuery = useQuery({
    ...doctypeSchemaQuery(doctype),
    enabled: Boolean(doctype),
  })
  const canCreate = schemaQuery.data?.permissions?.create === true
  const siteSettings = useSiteSettings()
  const currency = siteSettings.data?.currency || 'KES'
  const fieldsByName = new Map((schemaQuery.data?.doctype.fields || []).map((field) => [field.fieldname, field]))
  if (isLoading) return <div className="p-4"><SkeletonRows label="records" rows={4} columns={2} /></div>
  const rows = Array.isArray(data?.data) ? data.data : []
  const titleField = props.config.bindings?.title || 'name'
  const subtitleField = props.config.bindings?.subtitle || ''
  return <section aria-label={props.config.label || 'Records'}>
    <div className="mb-3 flex items-center justify-between gap-3"><h3 className="text-base font-semibold">{props.config.label || 'Records'}</h3>{canCreate && rows.length > 0 && <Button type="button" size="sm" onClick={() => props.onAction('create', { doctype })}><DesignIcon name="plus" size={14} />New record</Button>}</div>
    {rows.length === 0 ? <EmptyState title="No records yet" text="Your records will appear here when you add them.">{canCreate && <Button type="button" size="sm" className="mt-4" onClick={() => props.onAction('create', { doctype })}><DesignIcon name="plus" size={14} />Add the first record</Button>}</EmptyState> : <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3" aria-label={props.config.label || 'Records'}>
      {rows.map((row: any, i: number) => {
        const content = getRecordCardContent(row, { title: titleField, subtitle: subtitleField }, i)
        return <button key={row.name || i} type="button" className="group min-w-0 rounded-lg border bg-card p-4 text-left transition-colors hover:border-primary/50 hover:bg-muted/30 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring" aria-label={`Open ${content.title}`} onClick={() => props.onAction('select', { name: row.name, row })}>
          <strong className="block break-words text-sm font-semibold">{content.title}</strong>
          {content.subtitle && <p className="mt-1 truncate text-sm text-muted-foreground">{formatDisplayDate(content.subtitle) || content.subtitle}</p>}
          {content.preview.length > 0 && <dl className="mt-3 grid grid-cols-2 gap-3 border-t pt-3">{content.preview.map(([key, value]) => <div key={key} className="min-w-0"><dt className="truncate text-[11px] text-muted-foreground">{fieldsByName.get(key)?.label || formatColumnLabel(key)}</dt><dd className="mt-0.5 truncate text-sm">{formatRecordValue(value, fieldsByName.get(key), currency)}</dd></div>)}</dl>}
        </button>
      })}
    </div>}
  </section>
}

function FilterBar(props: ViewComponentProps) {
  const [activeValue, setActiveValue] = React.useState('')
  const rows = Array.isArray(props.data?.data) ? props.data.data : []
  const doctype = String(props.config.source_doctype || '')
  const schemaQuery = useQuery({
    ...doctypeSchemaQuery(doctype),
    enabled: Boolean(doctype),
  })
  const fields = schemaQuery.data?.doctype.fields || []
  const configuredField = fields.find((candidate) => ['Select', 'Check'].includes(candidate.fieldtype))
  const fallbackField = ['status', 'network', 'product_type'].find((candidate) => rows.some((row: Record<string, any>) => row?.[candidate] != null))
  const field = configuredField?.fieldname || fallbackField
  if (!field) return null
  const options = configuredField?.fieldtype === 'Select'
    ? (configuredField.options || '').split('\n').map((option) => option.trim()).filter(Boolean)
    : []
  const values = options.length > 0
    ? options.slice(0, 6)
    : [...new Set(rows.map((row: Record<string, any>) => row?.[field]).filter((value: unknown) => value != null && value !== ''))].slice(0, 6)

  return (
    <fieldset className="flex flex-wrap items-center gap-2" aria-label={props.config.label || 'Filter records'}>
      <legend className="mr-1 text-xs font-semibold uppercase tracking-wide text-muted-foreground">{configuredField?.label || 'Filter'}</legend>
        <Button
          type="button"
          aria-pressed={activeValue === ''}
          variant={activeValue === '' ? 'default' : 'outline'}
          size="sm"
          onClick={() => { setActiveValue(''); props.onAction('filter', { field: field || '', value: '' }) }}
        >
          All records
        </Button>
      {values.length > 0 ? (
        values.map((value) => (
          <Button
            key={String(value)}
            type="button"
            aria-label={`Filter by ${String(value)}`}
            aria-pressed={activeValue === String(value)}
            variant={activeValue === String(value) ? 'default' : 'outline'}
            size="sm"
            onClick={() => { setActiveValue(String(value)); props.onAction('filter', { field: field || '', value }) }}
          >
            {String(value)}
          </Button>
        ))
      ) : (
      <span className="uk-text-meta">No filters available</span>
      )}
    </fieldset>
  )
}

function SearchBox(props: ViewComponentProps) {
  return (
    <div className="relative w-full max-w-[26rem]">
      <Search aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
      <Input
        type="text"
        variant="toolbar"
        maxLength={128}
        placeholder="Search records…"
        aria-label={props.config.label || 'Search records'}
        className="h-10 pl-9"
        onChange={(e) => props.onAction('search', { value: e.target.value })}
      />
    </div>
  )
}

const insightFrame = 'p-3.5 rounded-ws-card bg-ws-paper border border-ws-line flex flex-col gap-2 text-[13px]'

function InsightsPanel(props: ViewComponentProps) {
  const payload: Record<string, unknown> = props.data && typeof props.data === 'object' ? props.data : {}
  const stats: { title: string; value: number }[] = []
  const distributions: { title: string; data: { name: string; value: number }[] }[] = []

  for (const [key, value] of Object.entries(payload)) {
    if (typeof value === 'number') {
      stats.push({ title: key.replace(/_/g, ' '), value })
      continue
    }
    if (value && typeof value === 'object' && !Array.isArray(value)) {
      const series = Object.entries(value as Record<string, unknown>)
      if (series.length > 0 && typeof series[0][1] === 'number') {
        distributions.push({
          title: key.replace(/_/g, ' '),
          data: series.map(([name, amount]) => ({ name, value: amount as number })),
        })
      }
    }
  }
  const trend = Array.isArray(payload.trend) ? (payload.trend as { bucket: string; value: number }[]) : undefined

  // TODO(design): sentence insights with tone icons need an insights payload from the Engine
  if (stats.length === 0 && distributions.length === 0 && !trend) {
    return <EmptyPanel title="No insights yet" hint="Insights appear when there are records." />
  }
  return (
    <div className={insightFrame}>
      {props.config.label && <strong>{props.config.label}</strong>}
      <div className="flex flex-col gap-3">
        {stats.length > 0 && (
          <MetricRow label={props.config.label || 'Metrics'}>
            {stats.slice(0, 4).map((stat) => (
              <StatCard key={stat.title} title={stat.title} value={stat.value} formatter={formatDisplayNumber} />
            ))}
          </MetricRow>
        )}
        {distributions.length > 0 && (
          <div className="grid gap-3 md:grid-cols-2">
            {distributions.map((item) => (
              <div key={item.title} className="flex flex-col gap-2">
                <strong className="text-[13px]">{item.title}</strong>
                <FrankenChart type="donut" categories={item.data.map((row) => row.name)} series={[{ name: 'Value', data: item.data.map((row) => row.value), type: 'bar' }]} height={260} />
              </div>
            ))}
          </div>
        )}
        {trend && (
          <div className="flex flex-col gap-2">
            <strong className="text-[13px]">Trend</strong>
            <TimeSeriesChart title="Trend" data={trend} bare />
          </div>
        )}
      </div>
    </div>
  )
}

function SplitView(props: ViewComponentProps) {
  return <div className="grid h-full gap-4 lg:grid-cols-[280px_1fr] xl:grid-cols-[300px_1fr_260px]">{props.children}</div>
}

export const COMPONENT_REGISTRY = {
  record_table: createStaticEntry(RecordTable, ['tables']),
  record_form: createStaticEntry(RecordForm, ['forms']),
  record_detail: createStaticEntry(RecordDetail, ['detail']),
  record_list: createStaticEntry(RecordList, ['lists']),
  record_cards: createStaticEntry(RecordCards, ['cards']),
  filter_bar: createStaticEntry(FilterBar, ['filters']),
  search_box: createStaticEntry(SearchBox, ['filters']),
  insights_panel: createStaticEntry(InsightsPanel, ['dashboard', 'charts', 'analytics']),
  split_view: createStaticEntry(SplitView, ['split']),
  kanban_board: createLazyEntry(() => import('./ManifestRecordBoard'), ['kanban']),
  approval_queue: createLazyEntry(() => import('./ApprovalQueue'), ['workflow']),
  calendar_view: createLazyEntry(() => import('./ManifestRecordCalendar'), ['calendar']),
  dashboard_grid: createLazyEntry(() => import('./DashboardGrid'), ['dashboard']),
  metric_card: createLazyEntry(() => import('./MetricCard'), ['dashboard']),
  chart: createLazyEntry(() => import('./ChartView'), ['charts']),
  scanner_input: createLazyEntry(() => import('./ScannerInput'), ['scanner']),
  product_grid: createLazyEntry(() => import('./ProductGrid'), ['commerce']),
  product_finder: createLazyEntry(() => import('./ProductFinder'), ['commerce']),
  cart_panel: createLazyEntry(() => import('./CartPanel'), ['commerce']),
  payment_panel: createLazyEntry(() => import('./PaymentPanel'), ['commerce']),
  tender_panel: createLazyEntry(() => import('./TenderPanel'), ['commerce']),
  scanner_count: createLazyEntry(() => import('./ScannerCount'), ['scanner']),
  document_preview: createLazyEntry(() => import('./DocumentPreview'), ['document']),
  confirmation_step: createLazyEntry(() => import('./ConfirmationStep'), ['wizard']),
  receipt_preview: createLazyEntry(() => import('./ReceiptPreview'), ['document']),
  drawer: createLazyEntry(() => import('./Drawer'), ['split']),
  category_tabs: createLazyEntry(() => import('./CategoryTabs'), ['commerce']),
  tabs: createLazyEntry(() => import('./Tabs'), ['split']),
  line_item_builder: createLazyEntry(() => import('./LineItemBuilder'), ['commerce']),
  wizard: createLazyEntry(() => import('./Wizard'), ['wizard']),
  checklist: createLazyEntry(() => import('./Checklist'), ['workflow']),
  recent_records: createLazyEntry(() => import('./RecentRecords'), ['lists']),
  public_form: createLazyEntry(() => import('./PublicForm'), ['public', 'forms']),
  workspace_dashboard: createLazyEntry(() => import('./WorkspaceDashboard'), ['dashboard']),
  print_layout: createLazyEntry(() => import('./PrintLayout'), ['print']),
  franken_card: createStaticEntry(FrankenCard),
  franken_button: createStaticEntry(FrankenButton),
  franken_badge: createStaticEntry(FrankenBadge),
  franken_input: createStaticEntry(FrankenInput),
  franken_table: createStaticEntry(FrankenTable, ['tables']),
  query_summary: createStaticEntry(QuerySummary),
  data_provenance: createStaticEntry(DataProvenance),
  data_quality: createStaticEntry(DataQuality),
  comparison_metric: createStaticEntry(ComparisonMetric, ['dashboard']),
  refresh_state: createStaticEntry(RefreshState),
} satisfies Record<string, ComponentEntry>

export type ComponentTypeName = keyof typeof COMPONENT_REGISTRY

export function resolveComponentEntry(type: string, capabilities: string[] = []): ComponentEntry | undefined {
  const entry = COMPONENT_REGISTRY[type as ComponentTypeName]
  if (!entry) return undefined
  if (!entry.requiredCapabilities?.length) return entry
  if (capabilities.length === 0) return entry
  return entry.requiredCapabilities.every((capability) => capabilities.includes(capability)) ? entry : undefined
}

export function UnsupportedComponent({ config }: ViewComponentProps) {
  return (
    <div className="rounded-lg border border-dashed p-4 text-sm text-muted-foreground" role="alert">
      Unsupported component type: {config.type}
    </div>
  )
}
