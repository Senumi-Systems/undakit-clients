import { queryOptions, type QueryClient } from '@tanstack/react-query'
import { queryClient } from '@/lib/query-client'
import { hashTenantQueryKey } from '@/lib/tenant-query-scope'
import type { NavigationConfig } from '@/types/api'
import { isOwnerControlledDocType } from '@/components/views/owned-module-policy'
import { fetchDoctypeSchema } from './system'

// Routes name a record type by slug (`product`), forms by name (`Product`). Both resolve to the name through
// the tenant's cached navigation, so they share one cache entry; an unlisted type (a child table) is its name.
export function doctypeName(doctype: string): string {
  const navigations = queryClient.getQueriesData<NavigationConfig>({
    queryKey: ['navigation'],
    predicate: (query) => query.queryHash === hashTenantQueryKey(query.queryKey),
  })
  for (const [, navigation] of navigations) {
    for (const group of navigation?.modules ?? []) {
      const item = group.doctypes.find((entry) => entry.resource_name === doctype || entry.name === doctype)
      if (item) return item.name
    }
  }
  return doctype
}

// The one query for a record type's schema. A schema changes only with the config, so it stays fresh
// until a reply carries a newer config version (see config-version.ts).
export function doctypeSchemaQuery(doctype: string) {
  const name = doctypeName(doctype)
  return queryOptions({
    queryKey: ['doctype', name] as const,
    queryFn: async ({ client }) => {
      const schema = await fetchDoctypeSchema(name)
      // Asked by slug before the navigation loaded: file the answer under the name as well.
      const actual = schema.doctype.name
      if (actual !== name) client.setQueryData(['doctype', actual], schema)
      return schema
    },
    staleTime: Infinity,
  })
}

// Loads a record type's schema, then its child-table schemas side by side; a failure is left to the form.
export async function ensureRecordSchemas(client: QueryClient, doctype: string): Promise<void> {
  try {
    const schema = await client.ensureQueryData(doctypeSchemaQuery(doctype))
    // An owner-controlled page reads its rows through the catalog, never through child schemas.
    if (isOwnerControlledDocType(schema.doctype)) return
    const tables = schema.doctype.fields.filter((field) => field.fieldtype === 'Table' && field.options && !field.child_fields)
    await Promise.allSettled(tables.map((field) => client.ensureQueryData(doctypeSchemaQuery(field.options))))
  } catch { /* the form shows its own load error */ }
}

// Props for a control that opens a record form: pointing at (or touching) or focusing it starts the schema loads.
export function preloadRecordFormProps(doctype: string) {
  const preload = () => void ensureRecordSchemas(queryClient, doctype)
  return { onPointerEnter: preload, onFocus: preload }
}
