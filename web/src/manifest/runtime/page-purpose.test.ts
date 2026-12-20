import { describe, expect, it } from 'vitest'
import type { DocType } from '@/types/undakit'
import { createStandardPageManifest } from './standard-pages'
import { plainTableSource } from './page-purpose'

const products: DocType = {
  name: 'Product', module: 'Retail', is_submittable: false, is_child_table: false, is_single: false,
  track_changes: true, title_field: 'product_name', search_fields: 'product_name', sort_field: 'modified',
  sort_order: 'DESC', description: '',
  fields: [{
    fieldname: 'product_name', fieldtype: 'Data', label: 'Product name', options: '', reqd: true, unique: false,
    default: '', hidden: false, read_only: false, bold: false, in_list_view: true, in_standard_filter: false,
    search_index: true, description: '', depends_on: '', mandatory_depends_on: '', constraints: null, renamed_from: '',
  }],
}

describe('configured screen purpose', () => {
  it('routes a plain table screen to the existing spreadsheet table', () => {
    expect(plainTableSource(createStandardPageManifest(products, 'table'))).toBe('Product')
    expect(plainTableSource(createStandardPageManifest(products, 'overview'))).toBe('Product')
  })

  it('keeps a saved filtered table route from redirecting to the unfiltered sheet', () => {
    const filteredTable = createStandardPageManifest(products, 'table')
    filteredTable.spec.resources[0].params.filters = [{ field: 'status', op: '=', value: 'Open' }]
    expect(plainTableSource(filteredTable)).toBeUndefined()
  })

  it('keeps screens that add a distinct task or presentation', () => {
    expect(plainTableSource(createStandardPageManifest(products, 'form'))).toBeUndefined()
    expect(plainTableSource(createStandardPageManifest(products, 'cards'))).toBeUndefined()

    const customWorkflow = createStandardPageManifest(products, 'table')
    customWorkflow.spec.actions.push({ id: 'checkout', command: 'create_transaction', input: {}, invalidate: [] })
    expect(plainTableSource(customWorkflow)).toBeUndefined()

    const aiNamedTable = createStandardPageManifest(products, 'table')
    aiNamedTable.metadata.name = 'Products'
    aiNamedTable.spec.route = '/products'
    expect(plainTableSource(aiNamedTable)).toBe('Product')
  })
})
