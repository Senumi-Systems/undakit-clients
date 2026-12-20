import type { PageManifest } from '../schema/page'

/** Returns the source table when a configured screen is only its plain list.
 * That list already has a first-class spreadsheet route in the workspace. */
export function plainTableSource(manifest?: PageManifest | null): string | undefined {
  if (!manifest || manifest.spec.actions.length > 0 || manifest.spec.layout.children.length !== 1) return
  if (manifest.spec.resources.length !== 1) return
  const [component] = manifest.spec.layout.children
  const [resource] = manifest.spec.resources
  if (
    component.component !== 'record_table'
    || component.children?.length
    || component.actions?.length
    || resource.query !== 'document.list'
    || typeof resource.params.doctype !== 'string'
    || !resource.params.doctype.trim()
    || hasSavedFilters(resource.params.filters)
    || (component.data && component.data !== `${resource.id}.data`)
  ) return
  const source = component.props.source_doctype
  if (typeof source === 'string' && source && source !== resource.params.doctype) return
  return resource.params.doctype
}

function hasSavedFilters(value: unknown): boolean {
  if (Array.isArray(value)) return value.length > 0
  if (typeof value === 'string') return value.trim() !== '' && value.trim() !== '[]' && value.trim() !== 'null'
  return false
}
