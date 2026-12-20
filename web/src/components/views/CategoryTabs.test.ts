import { describe, expect, it } from 'vitest'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import CategoryTabs, { categoryTabsFromRecords } from './CategoryTabs'

describe('category tabs', () => {
  it('shows category names while preserving category IDs as filter values', () => {
    const options = categoryTabsFromRecords(
      [{ category: 'PC-0001' }, { category: 'PC-0002' }, { category: 'PC-0001' }],
      'category',
      new Map([
        ['PC-0001', 'Drinks'],
        ['PC-0002', 'Food'],
      ]),
    )

    expect(options).toEqual([
      { value: 'PC-0001', label: 'Drinks' },
      { value: 'PC-0002', label: 'Food' },
    ])
  })

  it('does not expose IDs when a category name is unavailable', () => {
    expect(categoryTabsFromRecords([{ category: 'PC-0001' }], 'category', new Map())).toEqual([])
  })

  it('uses a declared category resource to label linked product categories', () => {
    const markup = renderToStaticMarkup(createElement(CategoryTabs, {
      config: {
        id: 'categories', type: 'category_tabs', region: 'main', position: 0,
        source_doctype: 'Product', resource_bindings: { categories: 'category_records' },
        bindings: { group_field: 'category', category_label_field: 'category_name' },
      },
      data: { data: [{ category: 'PC-0001' }] },
      resources: {
        categories: { kind: 'normal', data: { data: [{ name: 'PC-0001', category_name: 'Drinks' }] } },
      },
      onAction: () => {},
    }))

    expect(markup).toContain('Drinks')
    expect(markup).not.toContain('PC-0001')
  })
})
