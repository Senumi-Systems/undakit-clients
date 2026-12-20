import type { DocType, Field } from '@/types/undakit'
import type { PageComponent, PageLayoutType, PageManifest, PageResource } from '../schema/page'
import { createBlankPageManifest } from '../schema/page'

export type StandardPageKind = 'table' | 'cards' | 'form' | 'detail' | 'overview'

export const DEFAULT_STANDARD_PAGE_KINDS: StandardPageKind[] = ['table']

export const STANDARD_PAGE_KINDS: Array<{ kind: StandardPageKind; label: string; description: string }> = [
  { kind: 'table', label: 'Record table', description: 'Use when it will be part of a larger custom workflow. Every table already has a spreadsheet page.' },
  { kind: 'cards', label: 'Browse records', description: 'A visual browsing task for customers or mobile users.' },
  { kind: 'form', label: 'Guided entry', description: 'A focused way to collect details when a row is too complex to enter in the table.' },
  { kind: 'detail', label: 'Record review', description: 'A review task with selected details and related records.' },
  { kind: 'overview', label: 'Table overview', description: 'A table-based start page. Add metrics or actions to make it useful.' },
]

export function createStandardPageManifest(doctype: DocType, kind: StandardPageKind): PageManifest {
  const route = `/${slugify(doctype.name)}-${kind}`
  const listFields = selectListFields(doctype)
  const title = doctype.title_field || listFields[0] || 'name'
  const manifest = createBlankPageManifest()
  const baseCapabilities = capabilitiesForKind(kind)
  const capabilities = baseCapabilities
  const resources: PageResource[] = [
    {
      id: 'primary',
      query: 'document.list',
      params: { doctype: doctype.name, limit: 50 },
    },
  ]
  return {
    ...manifest,
    metadata: {
      ...manifest.metadata,
      name: `${slugify(doctype.name)}-${kind}`,
      package: doctype.module ? `tenant.${slugify(doctype.module)}` : manifest.metadata.package,
    },
    spec: {
      ...manifest.spec,
      route,
      capabilities,
      resources,
      layout: {
        type: layoutForKind(kind),
        columns: 12,
        children: componentsForKind(doctype, kind, listFields, title),
      },
    },
  }
}

/** Project a page manifest into the Engine's versioned View configuration shape. */
export function pageManifestConfigView(manifest: PageManifest) {
  const primaryResource = manifest.spec.resources[0]
  const sourceDocType = typeof primaryResource?.params.doctype === 'string' ? primaryResource.params.doctype : ''
  const actions = new Map(manifest.spec.actions.map((action) => [action.id, action]))
  const components = (items: PageComponent[]): Array<Record<string, unknown>> => items.map((item) => ({
    id: item.id,
    type: item.component,
    version: item.version,
    region: item.region,
    label: typeof item.props.title === 'string' ? item.props.title : item.component,
    source_doctype: item.props.source_doctype,
    data: item.data,
    resource_bindings: item.resource_bindings,
    bindings: item.props.bindings,
    context: item.props.context,
    filters: item.props.filters,
    actions: (item.actions ?? []).flatMap((id) => {
      const action = actions.get(id)
      return action ? [{ id: action.id, trigger: 'on_click', type: action.command, config: action.input }] : []
    }),
    desktop_columns: item.props.desktop_columns,
    mobile_columns: item.props.mobile_columns,
    components: components(item.children ?? []),
    position: item.position,
    span: item.span,
  }))

  return {
    name: manifest.metadata.name,
    route: manifest.spec.route,
    type: manifest.spec.resources.some((resource) => resource.query === 'document.list')
      ? 'collection'
      : manifest.spec.layout.type === 'grid' ? 'dashboard' : 'custom',
    layout: manifest.spec.layout.type,
    label: manifest.metadata.name,
    module: manifest.metadata.package,
    source_doctype: sourceDocType,
    task: manifest.spec.task,
    resources: manifest.spec.resources,
    components: components(manifest.spec.layout.children),
    public_access: {
      enabled: manifest.metadata.status === 'active',
      components: manifest.spec.capabilities,
      allow_mutations: manifest.spec.offline === 'queue_writes' || manifest.spec.offline === 'full_slice',
    },
    page_manifest: manifest,
  }
}

export function bindComponentToPrimaryResource(component: PageComponent, doctype: DocType | string, position: number): PageComponent {
  const doctypeName = typeof doctype === 'string' ? doctype : doctype.name
  return {
    ...component,
    position,
    data: component.component === 'search_box' || component.component === 'filter_bar' ? undefined : 'primary.data',
    props: {
      ...component.props,
      source_doctype: doctypeName,
    },
  }
}

export function selectListFields(doctype: DocType): string[] {
  const title = doctype.title_field ? [doctype.title_field] : []
  const required = doctype.fields
    .filter((field) => isDisplayField(field) && field.reqd)
    .map((field) => field.fieldname)
  const visible = doctype.fields
    .filter((field) => isDisplayField(field) || field.fieldtype === 'Table' && !field.hidden && field.in_list_view)
    .filter((field) => field.in_list_view || field.fieldname === doctype.title_field)
    .map((field) => field.fieldname)
  const fallback = visible.length === 0
    ? doctype.fields.filter(isDisplayField).map((field) => field.fieldname)
    : []
  const allDisplayFields = doctype.fields.filter(isDisplayField).map((field) => field.fieldname)
  return unique(['name', ...title, ...required, ...visible, ...fallback])
}

function componentsForKind(doctype: DocType, kind: StandardPageKind, listFields: string[], title: string): PageComponent[] {
  if (kind === 'form') {
    return [
      component('record_form', 'main', 0, {
        title: 'Enter details',
        source_doctype: doctype.name,
      }, ['forms']),
    ]
  }

  if (kind === 'detail') {
    return [
      component('record_detail', 'main', 0, {
        title: 'Record preview',
        source_doctype: doctype.name,
      }, ['detail']),
      component('record_table', 'side', 1, {
        title: 'Recent records',
        source_doctype: doctype.name,
        desktop_columns: listFields.slice(0, 4),
      }, ['tables']),
    ]
  }

  if (kind === 'overview') {
    return [
      component('record_table', 'main', 0, {
        title: `${doctype.name} records`,
        source_doctype: doctype.name,
        desktop_columns: listFields,
      }, ['tables', 'filters']),
    ]
  }

  if (kind === 'cards') {
    return [
      component('search_box', 'main', 0, { title: `Search ${doctype.name}` }, ['filters'], undefined),
      component('filter_bar', 'main', 1, { title: `Filter ${doctype.name}` }, ['filters'], undefined),
      component('record_cards', 'main', 2, {
        title: doctype.name,
        source_doctype: doctype.name,
        bindings: {
          title,
          subtitle: listFields.find((field) => field !== title && field !== 'name') || title,
        },
      }, ['cards']),
    ]
  }

  return [
    component('record_table', 'main', 0, {
      title: doctype.name,
      source_doctype: doctype.name,
      desktop_columns: listFields,
    }, ['tables', 'filters']),
  ]
}

function component(
  type: string,
  region: string,
  position: number,
  props: Record<string, unknown>,
  capabilities: string[],
  data = 'primary.data',
): PageComponent {
  return {
    id: `${type}_${position + 1}`,
    component: type,
    version: 1,
    region,
    position,
    props,
    data,
    required_capabilities: capabilities,
    offline: 'read_only',
  }
}

function capabilitiesForKind(kind: StandardPageKind): string[] {
  if (kind === 'form') return ['forms']
  if (kind === 'detail') return ['dashboard', 'detail', 'tables']
  if (kind === 'cards') return ['dashboard', 'cards', 'filters']
  if (kind === 'overview') return ['dashboard', 'tables', 'filters']
  return ['dashboard', 'tables', 'filters']
}

function layoutForKind(kind: StandardPageKind): PageLayoutType {
  return kind === 'detail' ? 'two_panel' : kind === 'overview' ? 'grid' : 'single'
}

function isDisplayField(field: Field): boolean {
  return !field.hidden && !['Section Break', 'Column Break', 'Heading', 'Table', 'Password', 'JSON'].includes(field.fieldtype)
}

function unique(values: string[]): string[] {
  return Array.from(new Set(values.filter(Boolean)))
}

function slugify(value: string): string {
  return value.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'screen'
}
