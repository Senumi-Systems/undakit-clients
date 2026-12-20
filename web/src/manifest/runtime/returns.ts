import type { ApplicationCatalog, ApplicationCatalogOperation, ApplicationCatalogQuery, PaymentOperationContract } from '@/generated/engine-v2'
import type { PageComponent, PageManifest } from '@/manifest/schema/page'
import { optionLabel, walk } from './session-gate'
import { exactCartTotal } from '@/lib/checkout'
import { literalList } from '@/lib/tender'
import { formatDecimal } from '@/lib/query-values'

type Row = Record<string, unknown>
const obj = (value: unknown): Row => (value !== null && typeof value === 'object' && !Array.isArray(value) ? value as Row : {})

/** What the refund screen reads from the catalog and the register context; `problem` is set instead of a guess. */
export interface ReturnPlan {
  lines: ApplicationCatalogQuery; lineInput: string; quantity: string // lines query: sold_<quantity>, remaining_<quantity>, one input
  lookup?: { query: ApplicationCatalogQuery; receipt: string; context: string[] } // paid sale by receipt, scoped by the register's context inputs
  payments?: { query: ApplicationCatalogQuery; input: string } // a sale's payment lines, one input: the sale
  names?: { query: ApplicationCatalogQuery; field: string; source: string; title?: string } // line-entry lookup that names line items; title: the register's title binding on that lookup
  operation?: ApplicationCatalogOperation; payment?: PaymentOperationContract
  reference: string; reason: { field: string; options: string[] }; restock?: string // restock: boolean input, set only when the operation publishes it
  linesField: string; keys: string[]; price: string
  paymentsField: string; amountField: string; methods: string[]
  context: Record<string, string> // operation input -> session row field
  problem?: string
}

const properties = (catalog: ApplicationCatalog, ref: { id: string; version: number }) =>
  obj(obj(catalog.schemas.find((entry) => entry.ref.id === ref.id && entry.ref.version === ref.version)?.schema).properties)
const itemProperties = (schema: unknown) => obj(obj(obj(schema).items).properties)
const refOf = (query: ApplicationCatalogQuery) => `${query.owner_module_id}~${query.capability}~${query.name}`
const isString = (value: unknown): value is string => typeof value === 'string'

/** The `title` binding the register already uses to name rows of this lookup query (its product grid, scanner), if any. */
function titleBinding(manifest: PageManifest, query: ApplicationCatalogQuery): string | undefined {
  const reads = new Set(manifest.spec.resources.filter((resource) => resource.params.query_name === query.name && (resource.params.owner_module_id ?? query.owner_module_id) === query.owner_module_id).map((resource) => resource.id))
  let title: string | undefined
  walk(manifest.spec.layout.children, (component) => {
    const field = obj(component.props.bindings).title
    if (!title && typeof field === 'string' && field && Object.values(component.resource_bindings ?? {}).some((id) => reads.has(id))) title = field
  })
  return title
}

export const NOT_SET_UP = 'Returns are not set up for this register yet.'
const emptyPlan = { reference: '', reason: { field: '', options: [] }, linesField: '', keys: [], price: '', paymentsField: '', amountField: '', methods: [] }

/** The lookup queries of the return's owner: a paid sale by receipt (one input) scoped by the register context (the rest).
 * When a list query has the same shape, the one that returns a single sale is the lookup. */
function lookupFor(catalog: ApplicationCatalog, owner: string, context: string[]): ReturnPlan['lookup'] {
  const found = catalog.published_queries.flatMap((query) => {
    const inputs = Object.keys(properties(catalog, query.input_schema))
    const receipt = inputs.filter((field) => !context.includes(field))
    const scoped = inputs.filter((field) => context.includes(field))
    return query.owner_module_id === owner && receipt.length === 1 && scoped.length > 0 && ['name', 'creation'].every((field) => query.allowed_fields.includes(field))
      ? [{ query, receipt: receipt[0], context: scoped }] : []
  })
  // A receipt lookup answers with one sale; a list of sales with the same inputs (such as a cashier's own sales) is not it.
  const single = found.filter((entry) => entry.query.page_limit === 1)
  const pick = single.length > 0 ? single : found
  return pick.length === 1 ? pick[0] : undefined
}

/** The return operation's inputs by shape: the line and payment arrays, the register context, the sale reference, the reason
 * (an enum) and, when published, the restock flag (a boolean). Null when the operation does not fit. */
function returnMatch(catalog: ApplicationCatalog, operation: ApplicationCatalogOperation, found: { lines: ApplicationCatalogQuery; quantity: string; keys: string[] }, inputs: string[]) {
  const props = properties(catalog, operation.input_schema)
  const fields = Object.keys(props)
  const arrays = fields.filter((field) => obj(props[field]).type === 'array')
  const linesField = arrays.find((field) => [found.quantity, ...found.keys].every((key) => key in itemProperties(props[field])))
  const paymentsField = operation.payment?.lines_field ?? arrays.find((field) => field !== linesField)
  const rest = fields.filter((field) => !inputs.includes(field) && !arrays.includes(field))
  const reason = rest.find((field) => Array.isArray(obj(props[field]).enum))
  const restock = rest.find((field) => obj(props[field]).type === 'boolean')
  const reference = rest.filter((field) => field !== reason && field !== restock)
  if (!linesField || !paymentsField || arrays.length !== 2 || !reason || reference.length !== 1 || !inputs.every((field) => fields.includes(field))) return null
  return { props, linesField, paymentsField, reference: reference[0], reason: { field: reason, options: (obj(props[reason]).enum as unknown[]).filter(isString) }, restock }
}

/** The lines query publishes `sold_<q>`/`remaining_<q>`. The return operation (same owner) takes every register context
 * input, one array of lines with the line keys and `<q>`, one array of payments, the sale reference and a reason.
 * Null without a lines query; a plain `problem` when the operation is missing or ambiguous. */
export function returnPlan(manifest: PageManifest, catalog: ApplicationCatalog): ReturnPlan | null {
  const candidates = catalog.published_queries.flatMap((query) => {
    const quantity = query.allowed_fields.map((field) => /^sold_(.+)$/.exec(field)?.[1]).find((q) => q && query.allowed_fields.includes(`remaining_${q}`))
    const inputs = Object.keys(properties(catalog, query.input_schema))
    return quantity && inputs.length === 1 ? [{ lines: query, quantity, lineInput: inputs[0] }] : []
  })
  if (candidates.length !== 1) return candidates.length ? { ...candidates[0], ...emptyPlan, context: {}, problem: NOT_SET_UP } : null
  let source: PageComponent | undefined
  walk(manifest.spec.layout.children, (component) => { if (!source && Object.keys(obj(component.props.context)).length) source = component })
  const context = Object.fromEntries(Object.entries(obj(source?.props.context)).flatMap(([input, path]) => (typeof path === 'string' && path.includes('.') ? [[input, path.split('.')[1]]] : [])))
  const inputs = Object.keys(context)
  const [found] = candidates
  const owner = found.lines.owner_module_id
  const keys = found.lines.allowed_fields.filter((field) => field !== 'name' && field !== `sold_${found.quantity}` && field !== `remaining_${found.quantity}`)
  const matches = catalog.published_operations.flatMap((operation) => {
    if (operation.owner_module_id !== owner) return []
    const match = returnMatch(catalog, operation, { lines: found.lines, quantity: found.quantity, keys }, inputs)
    if (!match) return []
    const { props, linesField, paymentsField, reference, reason, restock } = match
    const lineProps = itemProperties(props[linesField]), pay = itemProperties(props[paymentsField])
    const price = keys.find((key) => ['number', 'integer'].includes(String(obj(lineProps[key]).type)))
    const numbers = Object.keys(pay).filter((field) => ['number', 'integer'].includes(String(obj(pay[field]).type)))
    const amountField = operation.payment?.amount_field ?? (numbers.length === 1 ? numbers[0] : '')
    const accepted = obj(pay.method).enum
    const allowed = Array.isArray(accepted) ? accepted.map(String) : []
    const configured = literalList(String(obj(source?.props.bindings).methods ?? ''))
    const methods = configured.length ? configured.filter((method) => allowed.includes(method)) : allowed.slice(0, 1)
    return amountField && price && methods.length && reason.options.length ? [{ operation, reference, reason, restock, linesField, price, paymentsField, amountField, methods, payment: operation.payment }] : []
  })
  // A sale's payment lines: one input (the sale) and each line's method and amount. Aggregates by method do not publish amount.
  const paying = catalog.published_queries.filter((query) => query.owner_module_id === owner && Object.keys(properties(catalog, query.input_schema)).length === 1 && ['method', 'amount'].every((field) => query.allowed_fields.includes(field)))
  const payments = paying.length === 1 ? paying[0] : undefined
  const layouts = catalog.published_operations.flatMap((operation) => {
    const layout = operation.presentation.line_entry
    const source = keys.find((field) => layout?.item_map[field])
    const query = source && catalog.published_queries.find((entry) => refOf(entry) === layout?.lookup_query)
    return query && source && layout ? [{ query, field: layout.item_map[source], source }] : []
  })
  const names = layouts[0] && { ...layouts[0], title: titleBinding(manifest, layouts[0].query) }
  const lookup = lookupFor(catalog, owner, inputs)
  const plan = { ...found, ...emptyPlan, context, keys, lookup, payments: payments && { query: payments, input: Object.keys(properties(catalog, payments.input_schema))[0] }, names }
  if (matches.length !== 1 || !lookup) return { ...plan, problem: NOT_SET_UP }
  return { ...plan, ...matches[0] }
}

/** A stored decimal for display: the engine sends 9 places ("2.000000000"); show "2" and "0.5". */
export const plainQuantity = (value: unknown): string => (value == null || value === '' ? '0' : formatDecimal(String(value)))

/** The line's name: the lookup row's title field, else its first text field that is not the identity or the matched key, else the raw key. */
export function lineLabel(line: Row, plan: Pick<ReturnPlan, 'names'>, found: Row | undefined): string {
  const title = plan.names?.title && found?.[plan.names.title]
  if (typeof title === 'string' && title) return title
  if (found && plan.names) return optionLabel(found, [plan.names.field])
  return String(line[plan.names?.source ?? 'name'] ?? line.name)
}

/** Exact refund: unit price times the chosen quantity, summed. */
export const refundTotal = (lines: Row[], picked: Record<string, string>, priceField: string): string =>
  exactCartTotal(lines.map((line) => ({ rate: String(line[priceField] ?? '0'), quantity: Number(picked[String(line.name)] ?? '0') })))

const typed = (value: unknown, schema: unknown) => (['number', 'integer'].includes(String(obj(schema).type)) ? Number(value) : value)

/** The return operation input: register context, the sale reference, the reason, the restock flag only when published,
 * chosen lines and one refund line equal to the total. */
export function returnInput(plan: ReturnPlan, catalog: ApplicationCatalog, args: { lines: Row[]; picked: Record<string, string>; receipt: string; reason: string; restock: boolean; row: Row; method: string; total: string; currency: string }): Row {
  const props = plan.operation ? properties(catalog, plan.operation.input_schema) : {}
  const lineProps = itemProperties(props[plan.linesField]), payProps = itemProperties(props[plan.paymentsField])
  const chosen = args.lines.filter((line) => /[1-9]/.test(args.picked[String(line.name)] ?? ''))
  const refund = { method: args.method, [plan.amountField]: typed(args.total, payProps[plan.amountField]), ...(plan.payment && { [plan.payment.currency_field]: args.currency }) }
  return {
    ...Object.fromEntries(Object.entries(plan.context).map(([input, field]) => [input, args.row[field]])),
    [plan.reference]: args.receipt,
    [plan.reason.field]: args.reason,
    ...(plan.restock && { [plan.restock]: args.restock }),
    [plan.linesField]: chosen.map((line) => ({
      ...Object.fromEntries(plan.keys.filter((key) => key in lineProps).map((key) => [key, typed(line[key], lineProps[key])])),
      [plan.quantity]: typed(args.picked[String(line.name)], lineProps[plan.quantity]),
    })),
    [plan.paymentsField]: [refund],
  }
}

/** Plain words for a refused or unconfirmed return; nothing is refunded on any of them. */
export function returnFailureMessage(error: unknown): string {
  const e = obj(error)
  const code = String(e.type ?? e.code ?? '').toUpperCase()
  const message = typeof e.message === 'string' ? e.message.trim() : ''
  const status = typeof e.status === 'number' ? e.status : 0
  if (/would fall below/i.test(message)) return 'Some of these items were already returned. Open the receipt again to see what is left.'
  if (code === 'NOT_FOUND' || status === 404) return 'That receipt was not found. Check the number and try again.'
  if (code === 'PERMISSION_DENIED' || status === 403) return 'You are not allowed to make this return.'
  if (message && (['CONFLICT', 'VALIDATION_FAILED'].includes(code) || [400, 409, 422].includes(status))) return `${message.replace(/\.?$/, '.')} Nothing was refunded.`
  return 'We could not confirm the refund. Try again: it will not be refunded twice.'
}

/** Pages a lookup query until every id is named, or its last page or the page cap; ids left over stay unnamed. */
export async function resolveNames(fetchPage: (cursor: string) => Promise<{ rows: Row[]; next?: string }>, ids: string[], field: string, maxPages = 20): Promise<Row[]> {
  const wanted = new Set(ids), found: Row[] = []
  let cursor = ''
  for (let page = 0; page < maxPages && wanted.size > 0; page += 1) {
    const { rows, next } = await fetchPage(cursor)
    for (const row of rows) if (wanted.delete(String(row[field]))) found.push(row)
    if (!next) break
    cursor = next
  }
  return found
}
