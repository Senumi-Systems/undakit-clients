import type { ApplicationCatalog, ApplicationCatalogQuery } from '@/generated/engine-v2'
import { inputFieldsFor, type QueryInputField } from '@/lib/published-queries'

const tokens = (text: string) => text.toLowerCase().split(/[^a-z0-9]+/).filter((token) => token.length >= 3)

function matchScore(query: ApplicationCatalogQuery, recordType: string): number {
  const name = query.name.toLowerCase()
  const capability = (query.capability ?? '').toLowerCase()
  return tokens(recordType).reduce((score, token) => score + (name.includes(token) ? 2 : 0) + (capability.includes(token) ? 1 : 0), 0)
}

/**
 * Which query tab to open first: the one named after the page's record type, then one
 * with no required inputs, then the first. Catalog data only; nothing is hard-coded.
 */
export function defaultQueryName(catalog: ApplicationCatalog, queries: ApplicationCatalogQuery[], recordType: string): string {
  let best: { name: string; score: number; needsInput: boolean } | undefined
  for (const query of queries) {
    const candidate = {
      name: query.name,
      score: matchScore(query, recordType),
      needsInput: inputFieldsFor(catalog, query).some((field) => field.required),
    }
    if (!best || candidate.score > best.score || (candidate.score === best.score && best.needsInput && !candidate.needsInput)) best = candidate
  }
  return best?.name ?? ''
}

/** Labels of required inputs with no value yet; the query must wait until this is empty. */
export function missingRequiredInputs(fields: QueryInputField[], values: Record<string, unknown>): string[] {
  return fields.filter((field) => field.required && (values[field.name] === undefined || values[field.name] === '')).map((field) => field.label)
}

/** The input a query uses to be keyed by a record of this type: "Sale" reads as `sale`. */
export const recordInputName = (recordType: string) => recordType.trim().toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '')

/**
 * Queries that read one record's related rows: their only required input is the record's own key
 * (`sale` for a Sale). The page's own list (`except`) is not repeated. Catalog data only.
 */
export function recordReads(catalog: ApplicationCatalog, queries: ApplicationCatalogQuery[], recordType: string, except?: string): ApplicationCatalogQuery[] {
  const key = recordInputName(recordType)
  if (!key) return []
  return queries.filter((query) => {
    if (query.name === except) return false
    const required = inputFieldsFor(catalog, query).filter((field) => field.required)
    return required.length === 1 && required[0].name === key
  })
}

/** Input for the page's list: asks for the record by `name` when the list accepts it, so older records resolve. */
export function recordHeaderInput(catalog: ApplicationCatalog, query: ApplicationCatalogQuery, recordKey: string): Record<string, unknown> {
  return inputFieldsFor(catalog, query).some((field) => field.name === 'name' && !field.required) ? { name: recordKey } : {}
}
