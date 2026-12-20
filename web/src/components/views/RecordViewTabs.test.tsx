// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { RecordViewTabs, type SavedViewTabs } from './RecordViewTabs'
import type { RecordView } from './record-views'
import type { SavedRecordView } from './record-saved-views'

afterEach(() => cleanup())

function tabs(value: RecordView, views: RecordView[] = ['grid', 'cards'], onChange = vi.fn()) {
  render(<RecordViewTabs views={views} value={value} onChange={onChange} />)
  return { list: screen.getByRole('tablist', { name: 'Views' }), onChange }
}

describe('RecordViewTabs', () => {
  it('marks the current view selected and only it reachable by Tab', () => {
    const { list } = tabs('cards')
    const grid = within(list).getByRole('tab', { name: 'Grid' })
    const cards = within(list).getByRole('tab', { name: 'Cards' })
    expect(grid.getAttribute('aria-selected')).toBe('false')
    expect(cards.getAttribute('aria-selected')).toBe('true')
    expect(cards.tabIndex).toBe(0)
    expect(grid.tabIndex).toBe(-1)
  })

  it('selects a view on click', () => {
    const { list, onChange } = tabs('grid')
    fireEvent.click(within(list).getByRole('tab', { name: 'Cards' }))
    expect(onChange).toHaveBeenCalledWith('cards')
  })

  it('moves between tabs with the arrow keys, wrapping at both ends', () => {
    const { list, onChange } = tabs('grid', ['grid', 'cards', 'board'])
    fireEvent.keyDown(list, { key: 'ArrowRight' })
    expect(onChange).toHaveBeenLastCalledWith('cards')
    fireEvent.keyDown(list, { key: 'ArrowLeft' })
    expect(onChange).toHaveBeenLastCalledWith('board')
    fireEvent.keyDown(list, { key: 'End' })
    expect(onChange).toHaveBeenLastCalledWith('board')
    fireEvent.keyDown(list, { key: 'Home' })
    expect(onChange).toHaveBeenLastCalledWith('grid')
  })

  it('keeps the tab label for screen readers on phones, where the tab is icon-only', () => {
    const { list } = tabs('grid')
    const label = within(within(list).getByRole('tab', { name: 'Cards' })).getByText('Cards')
    expect(label.className).toContain('@max-[640px]/list:sr-only')
  })

  it('renders only the views it is given', () => {
    const { list } = tabs('grid')
    expect(within(list).getAllByRole('tab').map((tab) => tab.textContent)).toEqual(['Grid', 'Cards'])
  })
})

describe('RecordViewTabs saved views', () => {
  const saved = (id: string, name: string, extra: Partial<SavedRecordView> = {}): SavedRecordView => ({
    id, name, shared: false, view: 'grid', filters: { match: 'all', rules: [] }, sort: '', columns: { hidden: [], order: [] }, density: 'comfortable', ...extra,
  })

  function savedTabs(overrides: Partial<SavedViewTabs> = {}) {
    const handlers = { onSelect: vi.fn(), onRename: vi.fn() }
    const props: SavedViewTabs = { views: [saved('a', 'Owe money'), saved('b', 'Wholesale', { shared: true })], selectedId: null, dirtyId: null, ...handlers, ...overrides }
    render(<RecordViewTabs views={['grid', 'cards']} value="grid" onChange={vi.fn()} saved={props} />)
    return { list: screen.getByRole('tablist', { name: 'Views' }), handlers }
  }

  it('shows the built-in views, then the saved ones, in one tablist', () => {
    const { list } = savedTabs()
    expect(within(list).getAllByRole('tab').map((tab) => tab.textContent)).toEqual(['Grid', 'Cards', 'Owe money', 'WholesaleShared'])
  })

  it('marks a saved view selected and clears the built-in selection', () => {
    const { list } = savedTabs({ selectedId: 'b' })
    expect(within(list).getByRole('tab', { name: 'Grid' }).getAttribute('aria-selected')).toBe('false')
    expect(within(list).getByRole('tab', { name: /Wholesale/ }).getAttribute('aria-selected')).toBe('true')
  })

  it('marks a shared view and the selected view with unsaved changes', () => {
    const { list } = savedTabs({ selectedId: 'a', dirtyId: 'a' })
    expect(within(list).getByTitle('Shared with everyone').textContent).toBe('Shared')
    expect(within(list).getByLabelText('Unsaved changes')).toBeTruthy()
  })

  it('selects a saved view on click and starts a rename on double-click', () => {
    const { list, handlers } = savedTabs()
    fireEvent.click(within(list).getByRole('tab', { name: 'Owe money' }))
    expect(handlers.onSelect).toHaveBeenCalledWith(expect.objectContaining({ id: 'a' }))
    fireEvent.doubleClick(within(list).getByRole('tab', { name: 'Owe money' }))
    expect(handlers.onRename).toHaveBeenCalledWith(expect.objectContaining({ id: 'a' }))
  })

  it('moves with the arrow keys from the last built-in view into the saved views', () => {
    const handlers = { onSelect: vi.fn(), onRename: vi.fn() }
    const views: SavedRecordView[] = [saved('a', 'Owe money')]
    render(<RecordViewTabs views={['grid', 'cards']} value="cards" onChange={vi.fn()} saved={{ views, selectedId: null, dirtyId: null, ...handlers }} />)
    const list = screen.getByRole('tablist', { name: 'Views' })
    fireEvent.keyDown(list, { key: 'ArrowRight' })
    expect(handlers.onSelect).toHaveBeenCalledWith(expect.objectContaining({ id: 'a' }))
  })
})
