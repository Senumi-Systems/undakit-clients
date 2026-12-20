import { describe, expect, it } from 'vitest'
import type { DocType } from '@/types/undakit'
import { createStandardPageManifest } from '@/manifest/runtime/standard-pages'
import type { PageManifestListEntry } from '@/lib/api/page-manifests'
import { applySavedTableView, savedTableViewsForDoctype } from './table-views'

const inventory: DocType = {
  name: 'Inventory Item', module: 'Home', is_submittable: false, is_child_table: false, is_single: false,
  track_changes: true, title_field: 'item_name', search_fields: 'item_name', sort_field: 'modified', sort_order: 'DESC', description: '',
  fields: [{ fieldname: 'item_name', fieldtype: 'Data', label: 'Item name', options: '', reqd: true, unique: false, default: '', hidden: false, read_only: false, bold: false, in_list_view: true, in_standard_filter: false, search_index: true, description: '', depends_on: '', mandatory_depends_on: '', constraints: null, renamed_from: '' }],
}

describe('saved table views', () => {
  it('offers only non-retired filtered views for the current table', () => {
    const entries: PageManifestListEntry[] = [
      { name: 'Warranty due', label: 'Warranty ending soon', route: '/warranty-due', layout: 'table', module: 'Home', status: 'active', purpose: 'table_view', source_doctype: 'Inventory Item' },
      { name: 'Purchase queue', label: 'Purchases', route: '/purchase-queue', layout: 'table', module: 'Home', status: 'active', purpose: 'table_view', source_doctype: 'Purchase' },
      { name: 'Old view', label: 'Old view', route: '/old', layout: 'table', module: 'Home', status: 'retired', purpose: 'table_view', source_doctype: 'Inventory Item' },
      { name: 'Checkout', label: 'Checkout', route: '/checkout', layout: 'two_panel', module: 'Home', status: 'active', purpose: 'workflow', source_doctype: 'Inventory Item' },
    ]
    expect(savedTableViewsForDoctype(entries, 'Inventory Item').map((view) => view.label)).toEqual(['Warranty ending soon'])
  })

  it('applies the saved filter while retaining the spreadsheet route and resource', () => {
    const standard = createStandardPageManifest(inventory, 'overview')
    const saved = createStandardPageManifest(inventory, 'table')
    saved.spec.route = '/warranty-due'
    saved.spec.resources[0].params.filters = [
      { field: 'warranty_end_date', op: '>=', value: '2026-10-29' },
      { field: 'warranty_end_date', op: '<=', value: '2026-11-28' },
    ]

    const selected = applySavedTableView(standard, saved, 'Inventory Item')
    expect(selected?.spec.route).toBe(standard.spec.route)
    expect(selected?.spec.resources[0]).toMatchObject({
      id: 'primary', query: 'document.list',
      params: { doctype: 'Inventory Item', limit: 50, filters: saved.spec.resources[0].params.filters },
    })
    expect(standard.spec.resources[0].params).not.toHaveProperty('filters')
  })

  it('refuses to render a saved view without a matching, non-empty filter', () => {
    const standard = createStandardPageManifest(inventory, 'overview')
    const wrongTable = createStandardPageManifest(inventory, 'table')
    wrongTable.spec.resources[0].params.doctype = 'Purchase'
    expect(applySavedTableView(standard, wrongTable, 'Inventory Item')).toBeNull()

    const unfiltered = createStandardPageManifest(inventory, 'table')
    expect(applySavedTableView(standard, unfiltered, 'Inventory Item')).toBeNull()
  })
})
