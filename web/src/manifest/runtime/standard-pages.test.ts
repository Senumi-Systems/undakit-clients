import { describe, expect, it } from 'vitest'
import type { DocType } from '@/types/undakit'
import { validatePageManifestContract } from '../schema/page'
import { bindComponentToPrimaryResource, createStandardPageManifest, DEFAULT_STANDARD_PAGE_KINDS, pageManifestConfigView, selectListFields, STANDARD_PAGE_KINDS } from './standard-pages'

const doctype: DocType = {
  name: 'Sales Order',
  module: 'Sales',
  is_submittable: true,
  is_child_table: false,
  is_single: false,
  track_changes: true,
  title_field: 'customer_name',
  search_fields: 'customer_name,status',
  sort_field: 'modified',
  sort_order: 'DESC',
  description: '',
  fields: [
    field('customer_name', 'Data', true),
    field('status', 'Select', true),
    field('total', 'Currency', true),
    field('internal_note', 'Text', false),
    field('internal_json', 'JSON', true),
    field('items', 'Table', true),
  ],
}

describe('standard page generator', () => {
  it('starts with only the spreadsheet-like table and describes extra views in user terms', () => {
    expect(DEFAULT_STANDARD_PAGE_KINDS).toEqual(['table'])
    expect(STANDARD_PAGE_KINDS.map(({ label }) => label)).toEqual(['Record table', 'Browse records', 'Guided entry', 'Record review', 'Table overview'])
  })

  it('selects safe display fields from the doctype', () => {
    expect(selectListFields(doctype)).toEqual(['name', 'customer_name', 'status', 'total', 'items'])
  })

  it('includes explicitly selected child tables so the renderer can show row summaries', () => {
    const manifest = createStandardPageManifest(doctype, 'table')
    expect(manifest.spec.layout.children[0].props.desktop_columns).toContain('items')
  })

  it.each(['table', 'detail', 'overview'] as const)('leaves phone row columns to the design default on %s pages', (kind) => {
    const manifest = createStandardPageManifest(doctype, kind)
    const lists = manifest.spec.layout.children.filter((component) => component.component === 'record_table')
    expect(lists.length).toBeGreaterThan(0)
    for (const list of lists) expect(list.props).not.toHaveProperty('mobile_columns')
  })

  it('does not turn every displayable field into a table column', () => {
    expect(selectListFields({ ...doctype, fields: [...doctype.fields, field('unlisted_detail', 'Data', false)] })).not.toContain('unlisted_detail')
  })

  it('keeps required entry fields visible so new rows can use spreadsheet quick entry', () => {
    const receivedOn = { ...field('received_on', 'Date', false), reqd: true }
    expect(selectListFields({ ...doctype, fields: [...doctype.fields, receivedOn] })).toContain('received_on')
  })

  it('generates a standard table page with a primary doctype resource', () => {
    const manifest = createStandardPageManifest(doctype, 'table')

    expect(manifest.spec.route).toBe('/sales-order-table')
    expect(manifest.spec.capabilities).toEqual(['dashboard', 'tables', 'filters'])
    expect(manifest.spec.resources[0]).toMatchObject({
      id: 'primary',
      query: 'document.list',
      params: { doctype: 'Sales Order' },
    })
    expect(manifest.spec.layout.children.map((component) => component.component)).toEqual(['record_table'])
    expect(manifest.spec.layout.children[0]).toMatchObject({
      component: 'record_table',
      data: 'primary.data',
      props: {
        source_doctype: 'Sales Order',
        desktop_columns: ['name', 'customer_name', 'status', 'total', 'items'],
      },
    })
  })

  it('projects standard screens into the versioned Engine view snapshot', () => {
    const manifest = createStandardPageManifest(doctype, 'form')
    const view = pageManifestConfigView(manifest)

    expect(view).toMatchObject({
      name: 'sales-order-form',
      route: '/sales-order-form',
      type: 'collection',
      source_doctype: 'Sales Order',
      page_manifest: manifest,
      components: [{
        id: 'record_form_1',
        type: 'record_form',
        source_doctype: 'Sales Order',
        data: 'primary.data',
      }],
    })
  })

  it('binds guided card pages to the primary resource and summary fields', () => {
    const manifest = createStandardPageManifest(doctype, 'cards')

    expect(manifest.spec.layout.type).toBe('single')
    expect(manifest.spec.layout.children.map((component) => component.component)).toEqual([
      'search_box',
      'filter_bar',
      'record_cards',
    ])
    expect(manifest.spec.layout.children[0]).toMatchObject({
      component: 'search_box',
      data: 'primary.data',
    })
    expect(manifest.spec.layout.children[1]).toMatchObject({
      component: 'filter_bar',
      data: 'primary.data',
    })
    expect(manifest.spec.layout.children[2]).toMatchObject({
      data: 'primary.data',
      props: {
        source_doctype: 'Sales Order',
        bindings: {
          title: 'customer_name',
          subtitle: 'status',
        },
      },
    })
  })

  it('generates contract-valid guided templates for every supported preset', () => {
    for (const kind of ['table', 'cards', 'form', 'detail', 'overview'] as const) {
      const manifest = createStandardPageManifest(doctype, kind)

      expect(validatePageManifestContract(manifest)).toEqual([])
      expect(manifest.metadata.name).toBe(`sales-order-${kind}`)
      expect(manifest.spec.route).toBe(`/${'sales-order'}-${kind}`)
      expect(manifest.spec.layout.children.length).toBeGreaterThan(0)
      expect(manifest.spec.layout.children.every((component) => component.region === 'main' || component.region === 'side')).toBe(true)
      const bound = manifest.spec.layout.children.find((component) => component.props.source_doctype === 'Sales Order')
      expect(bound).toBeDefined()
    }
  })

  it('binds added components to the primary resource and doctype', () => {
    const component = bindComponentToPrimaryResource({
      id: 'cards',
      component: 'record_cards',
      version: 1,
      region: 'main',
      position: 0,
      props: {},
    }, doctype, 2)

    expect(component).toMatchObject({
      data: 'primary.data',
      position: 2,
      props: { source_doctype: 'Sales Order' },
    })
  })

  it('does not inject insights into generated overview pages', () => {
    const manifest = createStandardPageManifest(doctype, 'overview')

    expect(manifest.spec.capabilities).not.toContain('charts')
    expect(manifest.spec.layout.children.map((component) => component.component)).toEqual(['record_table'])
  })

  it('keeps generated form and detail pages contract-valid', () => {
    expect(validatePageManifestContract(createStandardPageManifest(doctype, 'form'))).toEqual([])
    expect(validatePageManifestContract(createStandardPageManifest(doctype, 'detail'))).toEqual([])
  })
})

function field(fieldname: string, fieldtype: DocType['fields'][number]['fieldtype'], inList: boolean): DocType['fields'][number] {
  return {
    fieldname,
    fieldtype,
    label: fieldname,
    options: '',
    reqd: false,
    unique: false,
    default: '',
    hidden: false,
    read_only: false,
    bold: false,
    in_list_view: inList,
    in_standard_filter: false,
    search_index: false,
    description: '',
    depends_on: '',
    mandatory_depends_on: '',
    constraints: null,
    renamed_from: '',
  }
}
