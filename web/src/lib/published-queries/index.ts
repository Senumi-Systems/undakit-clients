import type { ApplicationCatalog, ApplicationCatalogQuery, QueryResult } from '@/generated/engine-v2'
import { api } from '@/lib/api/client'

export type QueryInputKind = 'string' | 'number' | 'boolean' | 'enum'
export interface QueryInputField { name: string; label: string; kind: QueryInputKind; required: boolean; options?: string[]; default?: string | number | boolean }

interface JsonSchemaProperty { type?: string; enum?: unknown[]; title?: string; default?: unknown }
interface JsonSchemaObject { properties?: Record<string, JsonSchemaProperty>; required?: string[] }

const humanize = (name: string) => name.replaceAll('_', ' ').replace(/^\w/, (c) => c.toUpperCase())

/** Resolves the query's input schema ref against the catalog and flattens it into form fields. */
export function inputFieldsFor(catalog: ApplicationCatalog, query: ApplicationCatalogQuery): QueryInputField[] {
  const doc = catalog.schemas.find((s) => s.ref.id === query.input_schema.id && s.ref.version === query.input_schema.version)
  const schema = (doc?.schema ?? {}) as JsonSchemaObject
  const required = new Set(schema.required ?? [])
  return Object.entries(schema.properties ?? {}).map(([name, prop]) => {
    const options = Array.isArray(prop.enum) ? prop.enum.map(String) : undefined
    const kind: QueryInputKind = options ? 'enum' : prop.type === 'integer' || prop.type === 'number' ? 'number' : prop.type === 'boolean' ? 'boolean' : 'string'
    const fallback = ['string', 'number', 'boolean'].includes(typeof prop.default) ? prop.default as string | number | boolean : undefined
    return { name, label: prop.title ?? humanize(name), kind, required: required.has(name), options, default: fallback }
  })
}

/** Input seeded from the schema's own declared defaults; nothing is invented. */
export function defaultInput(fields: QueryInputField[]): Record<string, unknown> {
  return Object.fromEntries(fields.filter((field) => field.default !== undefined).map((field) => [field.name, field.default]))
}

/** Converts raw form strings into typed input, dropping empty values. */
export function buildQueryInput(fields: QueryInputField[], values: Record<string, string>): Record<string, unknown> {
  const input: Record<string, unknown> = {}
  for (const field of fields) {
    const raw = values[field.name]
    if (raw === undefined || raw === '') continue
    input[field.name] = field.kind === 'number' ? Number(raw) : field.kind === 'boolean' ? raw === 'true' : raw
  }
  return input
}

export interface QueryRows { columns: string[]; rows: Array<Record<string, unknown>> }

/** Normalises list, `{rows}` and single-object (aggregate) results to rows. */
export function rowsFromResult(data: unknown): QueryRows {
  const raw = Array.isArray(data) ? data : data && typeof data === 'object' && Array.isArray((data as { rows?: unknown }).rows) ? (data as { rows: unknown[] }).rows : data && typeof data === 'object' ? [data] : []
  const rows = raw.map((item) => (item && typeof item === 'object' ? item as Record<string, unknown> : { value: item }))
  const columns = [...new Set(rows.flatMap((row) => Object.keys(row)))]
  return { columns, rows }
}

export function runPublishedQuery(query: ApplicationCatalogQuery, input: Record<string, unknown>, cursor?: string): Promise<QueryResult> {
  return api.post<QueryResult>(query.route, { input, ...(cursor ? { cursor } : {}), limit: query.page_limit || undefined })
}
