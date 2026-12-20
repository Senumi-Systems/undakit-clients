import { useQueries } from '@tanstack/react-query'
import { doctypeSchemaQuery } from '@/lib/api/doctype-schema'
import { fetchList } from '@/lib/api/resources'
import type { DocTypeSchema } from '@/types/undakit'

export interface LinkRef {
  doctype: string
  name: string
}

/** The key a title is looked up by: the linked DocType and the record name. */
export function linkKey(doctype: string, name: string): string {
  return `${doctype}\u0000${name}`
}

/** A record name read from a stored value: text or a number, else empty. */
export function cellName(value: unknown): string {
  return typeof value === 'string' || typeof value === 'number' ? String(value) : ''
}

function titleFieldOf(schema: DocTypeSchema | undefined): string {
  const field = schema?.doctype.title_field
  return field !== undefined && field !== '' ? field : 'name'
}

// useLinkTitles resolves the title field of each linked record, the way parent
// Link fields do: the target DocType's title_field, read in one list call per
// target. Records with no title, and records the user cannot read, are absent
// from the map, so callers fall back to the name.
export function useLinkTitles(refs: LinkRef[]): Map<string, string> {
  const namesByTarget = new Map<string, string[]>()
  for (const ref of refs) {
    namesByTarget.set(ref.doctype, [...new Set([...(namesByTarget.get(ref.doctype) ?? []), ref.name])])
  }
  const targets = [...namesByTarget.keys()]
  const schemas = useQueries({
    queries: targets.map((doctype) => ({
      ...doctypeSchemaQuery(doctype),
      retry: false,
    })),
  })
  const records = useQueries({
    queries: targets.map((doctype, index) => {
      const names = namesByTarget.get(doctype) ?? []
      const titleField = titleFieldOf(schemas[index]?.data)
      return {
        queryKey: ['resource', doctype, 'link-titles', names, titleField],
        queryFn: () => fetchList(doctype, {
          limit: Math.max(names.length, 1),
          fields: [...new Set(['name', titleField])],
          filters: JSON.stringify([['name', 'in', names]]),
        }),
        enabled: names.length > 0 && Boolean(schemas[index]?.data),
        staleTime: 60_000,
        retry: false,
      }
    }),
  })
  const titles = new Map<string, string>()
  targets.forEach((doctype, index) => {
    const titleField = titleFieldOf(schemas[index]?.data)
    for (const row of records[index]?.data?.data ?? []) {
      const name = cellName(row.name)
      const title = cellName(row[titleField])
      if (name && title) titles.set(linkKey(doctype, name), title)
    }
  })
  return titles
}
