// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import CategoryTabs from './CategoryTabs'

afterEach(cleanup)
const props = (onAction = vi.fn()) => ({
  config: {
    id: 'tabs', type: 'category_tabs', region: 'main', position: 0, version: 2,
    resource_bindings: { items: 'items', categories: 'groups' },
    bindings: { group_field: 'category', category_label_field: 'category_name' },
  },
  // The items are already narrowed to one category: tabs must not shrink with them.
  data: { data: [{ name: 'ITM-1', category: 'PC-2' }] },
  resources: { categories: { kind: 'normal', data: { data: [
    { name: 'PC-1', category_name: 'Drinks' }, { name: 'PC-2', category_name: 'Food' }, { name: 'PC-3', category_name: 'Bakery' },
  ] } } },
  onAction,
})

describe('published category tabs', () => {
  it('lists All first, then every category from the categories query', () => {
    render(<CategoryTabs {...props()} />)
    expect(screen.getAllByRole('button').map((button) => button.textContent)).toEqual(['All', 'Drinks', 'Food', 'Bakery'])
  })

  it('selects a category by key and returns to All', () => {
    const onAction = vi.fn()
    render(<CategoryTabs {...props(onAction)} />)
    fireEvent.click(screen.getByRole('button', { name: 'Food' }))
    expect(onAction).toHaveBeenLastCalledWith('filter', { field: 'category', value: 'PC-2', doctype: '' })
    expect(screen.getByRole('button', { name: 'Food' }).getAttribute('aria-pressed')).toBe('true')
    fireEvent.click(screen.getByRole('button', { name: 'All' }))
    expect(onAction).toHaveBeenLastCalledWith('filter', { field: 'category', value: '', doctype: '' })
  })

  it('scrolls sideways on a phone with 48px, non-shrinking tabs', () => {
    render(<CategoryTabs {...props()} />)
    expect(screen.getByRole('button', { name: 'Food' }).parentElement?.className).toContain('overflow-x-auto')
    expect(screen.getByRole('button', { name: 'Food' }).className).toMatch(/min-h-12.*shrink-0|shrink-0.*min-h-12/)
  })

  it('shows only All, never raw ids, when the categories query is unavailable', () => {
    render(<CategoryTabs {...props()} resources={{ categories: { kind: 'error', message: 'no' } }} />)
    expect(screen.getAllByRole('button').map((button) => button.textContent)).toEqual(['All'])
  })
})
