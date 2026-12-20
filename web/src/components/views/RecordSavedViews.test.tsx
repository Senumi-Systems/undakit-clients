// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import type { DocTypeSchema } from '@/types/undakit'
import { useUIStore } from '@/lib/ui-store'
import { NO_FILTERS } from '@/lib/list-filters'
import { RecordViewSwitcher } from './RecordViewTabs'
import { SavedViewDialog } from './RecordSavedViews'
import { savedViewsKey, type SavedRecordView } from './record-saved-views'

const mocks = vi.hoisted(() => ({ toastShow: vi.fn(), setView: vi.fn(), view: 'grid' as string }))
vi.mock('@/components/ui/toast', () => ({ toast: { show: mocks.toastShow } }))
vi.mock('./use-record-view-route', () => ({
  useRecordViewRoute: () => ({ view: mocks.view, views: ['grid', 'cards'], setView: mocks.setView }),
}))

const schema = { doctype: { name: 'Sales', fields: [] }, permissions: {} } as unknown as DocTypeSchema
const key = savedViewsKey('', 'Sales')
const stored = (name: string, id = 'v1'): SavedRecordView => ({
  id, name, shared: false, view: 'grid', filters: NO_FILTERS, sort: '', columns: { hidden: [], order: [] }, density: 'comfortable',
})

beforeEach(() => {
  window.localStorage.clear()
  mocks.toastShow.mockReset()
  mocks.setView.mockReset()
  mocks.view = 'grid'
  useUIStore.setState({ filterStates: {}, sortStates: {}, columnStates: {}, density: 'comfortable' })
})
afterEach(() => cleanup())

describe('SavedViewDialog', () => {
  const views = [stored('Wholesale')]
  function dialog(props: Partial<Parameters<typeof SavedViewDialog>[0]> = {}) {
    const onSave = vi.fn()
    const onCancel = vi.fn()
    render(<SavedViewDialog mode="save" initialName="" views={views} summary="Saves no filters, the sort and the columns." onSave={onSave} onCancel={onCancel} {...props} />)
    return { onSave, onCancel, input: screen.getByRole('textbox') as HTMLInputElement }
  }

  it('shows the duplicate error inline once the person tries to save, and saves nothing', () => {
    const { onSave, input } = dialog()
    fireEvent.change(input, { target: { value: 'wholesale' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save' }))
    expect(screen.getByRole('alert').textContent).toBe('You already have a view called wholesale.')
    expect(input.getAttribute('aria-invalid')).toBe('true')
    expect(onSave).not.toHaveBeenCalled()
  })

  it('saves a trimmed name on Enter, and cancels on Escape', () => {
    const { onSave, onCancel, input } = dialog()
    fireEvent.change(input, { target: { value: '  Fresh  ' } })
    fireEvent.keyDown(input, { key: 'Enter' })
    expect(onSave).toHaveBeenCalledWith('Fresh')
    fireEvent.keyDown(input, { key: 'Escape' })
    expect(onCancel).toHaveBeenCalled()
  })

  it('offers Delete view only when renaming, and keeps the view name it is renaming free', () => {
    const onDelete = vi.fn()
    dialog({ mode: 'rename', initialName: 'Wholesale', editingId: 'v1', onDelete })
    fireEvent.click(screen.getByRole('button', { name: 'Delete view' }))
    expect(onDelete).toHaveBeenCalled()
    expect(screen.getByRole('dialog', { name: 'Rename view' })).toBeTruthy()
  })
})

describe('RecordViewSwitcher saved views', () => {
  it('the built-in tabs drop their labels at the narrow list width', () => {
    render(<RecordViewSwitcher schema={schema} />)
    const tabs = within(screen.getByRole('tablist', { name: 'Views' })).getAllByRole('tab')
    for (const tab of tabs) expect(tab.querySelector('span')?.className).toContain('@max-[640px]/list:sr-only')
  })

  it('keeps Save as view a named button that becomes an icon at the narrow list width', () => {
    render(<RecordViewSwitcher schema={schema} />)
    const save = screen.getByRole('button', { name: 'Save as view' })
    expect(save.className).toContain('@max-[640px]/list:size-8')
    expect(save.querySelector('svg')?.getAttribute('class')).toContain('@max-[640px]/list:block')
    expect(save.querySelector('span')?.className).toContain('@max-[640px]/list:sr-only')
  })

  it('saves the current view under a name, selects it, and lists it after the built-in tabs', () => {
    render(<RecordViewSwitcher schema={schema} />)
    fireEvent.click(screen.getByRole('button', { name: 'Save as view' }))
    fireEvent.change(screen.getByRole('textbox'), { target: { value: 'Big accounts' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save' }))
    const saved = JSON.parse(window.localStorage.getItem(key) ?? '[]') as SavedRecordView[]
    expect(saved).toEqual([expect.objectContaining({ name: 'Big accounts', view: 'grid', density: 'comfortable', shared: false })])
    const tabs = within(screen.getByRole('tablist', { name: 'Views' })).getAllByRole('tab')
    expect(tabs.map((tab) => tab.textContent)).toEqual(['Grid', 'Cards', 'Big accounts'])
    expect(tabs[2].getAttribute('aria-selected')).toBe('true')
  })

  it('stores the sort the list shows with the saved view', () => {
    useUIStore.setState({ sortStates: { Sales: 'owes DESC, name ASC' } })
    render(<RecordViewSwitcher schema={schema} />)
    fireEvent.click(screen.getByRole('button', { name: 'Save as view' }))
    fireEvent.change(screen.getByRole('textbox'), { target: { value: 'Owing first' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save' }))
    const saved = JSON.parse(window.localStorage.getItem(key) ?? '[]') as SavedRecordView[]
    expect(saved[0].sort).toBe('owes DESC, name ASC')
  })

  it('applies a saved view\'s sort when the view is opened, and clears a sort the view does not keep', () => {
    window.localStorage.setItem(key, JSON.stringify([{ ...stored('By name'), sort: 'name ASC' }, stored('Default order')]))
    useUIStore.setState({ sortStates: { Sales: 'owes DESC' } })
    render(<RecordViewSwitcher schema={schema} />)
    fireEvent.click(screen.getByRole('tab', { name: 'By name' }))
    expect(useUIStore.getState().sortStates.Sales).toBe('name ASC')
    fireEvent.click(screen.getByRole('tab', { name: 'Default order' }))
    expect(useUIStore.getState().sortStates.Sales).toBe('')
  })

  it('marks the selected view unsaved when the sort changes, and saves the new sort on update', () => {
    window.localStorage.setItem(key, JSON.stringify([{ ...stored('Plain'), sort: 'name ASC' }]))
    const { rerender } = render(<RecordViewSwitcher schema={schema} />)
    fireEvent.click(screen.getByRole('tab', { name: 'Plain' }))
    expect(screen.queryByLabelText('Unsaved changes')).toBeNull()
    useUIStore.setState({ sortStates: { Sales: 'owes DESC' } })
    rerender(<RecordViewSwitcher schema={schema} />)
    expect(screen.getByLabelText('Unsaved changes')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Save changes' }))
    const saved = JSON.parse(window.localStorage.getItem(key) ?? '[]') as SavedRecordView[]
    expect(saved[0].sort).toBe('owes DESC')
  })

  it('applies a saved view: its view type, filters, columns and density', () => {
    window.localStorage.setItem(key, JSON.stringify([{ ...stored('Compact cards'), view: 'cards', density: 'compact', columns: { hidden: ['phone'], order: [] } }]))
    render(<RecordViewSwitcher schema={schema} />)
    fireEvent.click(within(screen.getByRole('tablist', { name: 'Views' })).getByRole('tab', { name: 'Compact cards' }))
    expect(mocks.setView).toHaveBeenCalledWith('cards')
    expect(useUIStore.getState().density).toBe('compact')
    expect(useUIStore.getState().columnStates.Sales).toEqual({ hidden: ['phone'], order: [] })
  })

  it('shows the unsaved dot and offers Save changes when the selected view differs, and updates it', () => {
    window.localStorage.setItem(key, JSON.stringify([stored('Plain')]))
    const { rerender } = render(<RecordViewSwitcher schema={schema} />)
    fireEvent.click(screen.getByRole('tab', { name: 'Plain' }))
    mocks.view = 'cards'
    rerender(<RecordViewSwitcher schema={schema} />)
    expect(screen.getByLabelText('Unsaved changes')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Save changes' }))
    const saved = JSON.parse(window.localStorage.getItem(key) ?? '[]') as SavedRecordView[]
    expect(saved[0].view).toBe('cards')
    expect(toastMessages()).toContain('View updated.')
  })

  it('renames a saved view on double-click, and refuses a name another view has', () => {
    window.localStorage.setItem(key, JSON.stringify([stored('Plain', 'v1'), stored('Other', 'v2')]))
    render(<RecordViewSwitcher schema={schema} />)
    fireEvent.doubleClick(screen.getByRole('tab', { name: 'Plain' }))
    const input = screen.getByRole('textbox')
    fireEvent.change(input, { target: { value: 'other' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save' }))
    expect(screen.getByRole('alert').textContent).toBe('You already have a view called other.')
    fireEvent.change(input, { target: { value: 'Renamed' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save' }))
    const saved = JSON.parse(window.localStorage.getItem(key) ?? '[]') as SavedRecordView[]
    expect(saved.map((view) => view.name)).toEqual(['Renamed', 'Other'])
  })

  it('deletes a saved view from the rename dialog', () => {
    window.localStorage.setItem(key, JSON.stringify([stored('Plain')]))
    render(<RecordViewSwitcher schema={schema} />)
    fireEvent.doubleClick(screen.getByRole('tab', { name: 'Plain' }))
    fireEvent.click(screen.getByRole('button', { name: 'Delete view' }))
    expect(window.localStorage.getItem(key)).toBe('[]')
    expect(toastMessages()).toContain('View deleted.')
  })
})

function toastMessages(): string[] {
  return mocks.toastShow.mock.calls.map((call) => (call[0] as { message: string }).message)
}
