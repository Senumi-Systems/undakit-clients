import type { PageManifestListEntry } from '@/lib/api/page-manifests'
import type { PageManifest } from '@/manifest/schema/page'

export function savedTableViewsForDoctype(entries: PageManifestListEntry[], doctype: string): PageManifestListEntry[] {
  return entries.filter((entry) => entry.purpose === 'table_view'
    && entry.status !== 'retired'
    && entry.source_doctype === doctype
    && Boolean(entry.route))
}

/** Apply the saved filter scope to the ordinary spreadsheet manifest. A
 * malformed/mismatched saved view returns null so callers can fail closed. */
export function applySavedTableView(
  standard: PageManifest,
  savedView: PageManifest | undefined,
  doctype: string,
): PageManifest | null {
  if (!savedView) return null
  const source = savedView.spec.resources.find((resource) =>
    resource.query === 'document.list' && resource.params.doctype === doctype,
  )
  if (!source || !Array.isArray(source.params.filters) || source.params.filters.length === 0) return null
  return {
    ...standard,
    spec: {
      ...standard.spec,
      resources: standard.spec.resources.map((resource, index) => index === 0
        ? { ...resource, params: { ...resource.params, filters: source.params.filters } }
        : resource),
    },
  }
}
