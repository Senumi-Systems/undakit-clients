import type { ApplicationCatalog, ApplicationCatalogOperation, ApplicationCatalogQuery } from '@/generated/engine-v2'
import type { PageComponent, PageManifest, PageResource } from '@/manifest/schema/page'

type Row = Record<string, unknown>

export interface SessionGatePlan {
  /** Resource whose single row is the open session; components read context from it. */
  session: PageResource
  query?: ApplicationCatalogQuery
  /** The one operation that opens a session row; undefined when none or several match. */
  operation?: ApplicationCatalogOperation
  /** The operation input entered on the keypad. */
  amountField?: string
  amountType?: string
  /** Operation inputs filled from the chosen option row. */
  chosen: string[]
  /** The optional opening inputs (OPTIONAL_OPEN_INPUTS) the operation accepts; the form sends them only when listed here. */
  openInputs: string[]
  options?: PageResource
  problem?: string
}

/** Opening inputs that are neither a session field nor the keypad amount. They are optional and sent only when the schema has them. */
export const OPTIONAL_OPEN_INPUTS = ['opening_note', 'opening_counts']

const isRecord = (value: unknown): value is Row => value !== null && typeof value === 'object' && !Array.isArray(value)

export function walk(components: PageComponent[], visit: (component: PageComponent) => void) {
  for (const component of components) {
    visit(component)
    if (component.children) walk(component.children, visit)
  }
}

/**
 * Derives the session gate from the view: a component `context` map ({input: "resource.field"}) names
 * the session resource. The opening operation is the one operation of the session query's owner whose
 * inputs are all session row fields and include every mapped non-identity field; the input left over
 * is the keypad amount. Options come from the one published query resource no component reads.
 */
export function sessionGatePlan(manifest: PageManifest, catalog: ApplicationCatalog | null): SessionGatePlan | null {
  const mapped: string[] = []
  const referenced = new Set<string>()
  let sessionId = ''
  walk(manifest.spec.layout.children, (component) => {
    if (component.data) referenced.add(component.data.split('.')[0])
    for (const id of Object.values(component.resource_bindings ?? {})) referenced.add(id)
    const context = component.props.context
    if (!isRecord(context)) return
    for (const value of Object.values(context)) {
      if (typeof value !== 'string' || !value.includes('.')) continue
      const [id, field] = value.split('.', 2)
      sessionId ||= id
      if (id === sessionId && !mapped.includes(field)) mapped.push(field)
    }
  })
  const session = manifest.spec.resources.find((resource) => resource.id === sessionId && resource.query === 'published.query')
  if (!session) return null
  referenced.add(session.id)
  const chosen = mapped.filter((field) => field !== 'name')
  // The registers are the unread published query of the session's own module (a catalogue query the
  // view reads elsewhere, such as a lookup, is not one).
  const unread = manifest.spec.resources.filter((resource) => !referenced.has(resource.id) && resource.query === 'published.query' && resource.params.owner_module_id === session.params.owner_module_id)
  const plan: SessionGatePlan = { session, chosen, openInputs: [], options: unread.length === 1 ? unread[0] : undefined }
  plan.query = catalog?.published_queries.find((query) => query.owner_module_id === session.params.owner_module_id && query.name === session.params.query_name)
  if (!plan.query || !catalog) return { ...plan, problem: 'The till status is not available to you.' }
  const rowFields = new Set(plan.query.allowed_fields)
  const owner = plan.query.owner_module_id
  const inputs = (operation: ApplicationCatalogOperation) => {
    const document = catalog.schemas.find((entry) => entry.ref.id === operation.input_schema.id && entry.ref.version === operation.input_schema.version)
    return isRecord(document?.schema) && isRecord(document.schema.properties) ? document.schema.properties : {}
  }
  const required = (fields: string[]) => fields.filter((field) => !OPTIONAL_OPEN_INPUTS.includes(field))
  const matches = catalog.published_operations.filter((operation) => {
    const fields = Object.keys(inputs(operation))
    return operation.owner_module_id === owner && fields.length > 0 && required(fields).every((field) => rowFields.has(field)) && chosen.every((field) => fields.includes(field))
  })
  const operation = matches.length === 1 ? matches[0] : undefined
  const schema = operation ? inputs(operation) : {}
  const leftover = required(Object.keys(schema)).filter((field) => !chosen.includes(field))
  if (!operation || leftover.length !== 1) return { ...plan, problem: 'Opening a till is not set up for this register yet.' }
  if (chosen.length > 0 && !plan.options) return { ...plan, problem: 'No registers are set up for you yet.' }
  const amount = schema[leftover[0]]
  const openInputs = OPTIONAL_OPEN_INPUTS.filter((field) => field in schema)
  return { ...plan, operation, openInputs, amountField: leftover[0], amountType: isRecord(amount) && typeof amount.type === 'string' ? amount.type : undefined }
}

/**
 * The value a register view's context maps `key` to (for example `location: session.location`), read from the
 * bound resource's first row, which is the open session. Null when no component maps the key or the row lacks it.
 */
export function registerContextValue(manifest: PageManifest, resources: Record<string, { data?: unknown } | undefined>, key: string): string | null {
  let path = ''
  walk(manifest.spec.layout.children, (component) => {
    const context = component.props.context
    if (!path && isRecord(context) && typeof context[key] === 'string') path = context[key]
  })
  const [id, field] = path.split('.', 2)
  if (!id || !field) return null
  const envelope = resources[id]?.data
  const row = isRecord(envelope) && Array.isArray(envelope.data) ? envelope.data[0] : undefined
  const value = isRecord(row) ? row[field] : undefined
  return typeof value === 'string' || typeof value === 'number' ? String(value) || null : null
}

/** Operation inputs from an option row. A field the row lacks is the row itself (its name); only one may be missing. */
export function optionInput(row: Row, chosen: string[]): Record<string, unknown> | null {
  const missing = chosen.filter((field) => row[field] == null)
  if (missing.length > 1 || (missing.length === 1 && row.name == null)) return null
  return Object.fromEntries(chosen.map((field) => [field, row[field] ?? row.name]))
}

/** The first text field that is not an input or the identity, else the identity. */
export function optionLabel(row: Row, chosen: string[]): string {
  const label = Object.entries(row).find(([field, value]) => field !== 'name' && !chosen.includes(field) && typeof value === 'string' && value)
  return String(label?.[1] ?? row.name ?? '')
}

export function resultRows(result: unknown): Row[] {
  return isRecord(result) && Array.isArray(result.data) ? result.data.filter(isRecord) : []
}
