// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { RecordBulkBar } from './RecordBulkBar'
import { splitBulkActions, type BulkAction } from './record-bulk-actions'

afterEach(() => cleanup())

function action(id: string, extra: Partial<BulkAction> = {}): BulkAction {
  return { id, label: `Do ${id}`, onSelect: vi.fn(), ...extra }
}

describe('splitBulkActions', () => {
  it.each([
    [0, 0, 0],
    [2, 2, 0],
    [4, 4, 0],
    [5, 3, 2],
    [7, 3, 4],
  ])('%i actions: %i as buttons, %i in More', (count, buttons, more) => {
    const actions = Array.from({ length: count }, (_, index) => action(`a${index}`))
    const split = splitBulkActions(actions)
    expect(split.buttons).toHaveLength(buttons)
    expect(split.more).toHaveLength(more)
    expect([...split.buttons, ...split.more]).toEqual(actions)
  })
})

describe('RecordBulkBar', () => {
  it('names the count, keeps Clear, and runs each action by its name', () => {
    const onClear = vi.fn()
    const exportRows = vi.fn()
    render(<RecordBulkBar count={3} busy={false} onClear={onClear} actions={[action('export', { label: 'Export', onSelect: exportRows })]} />)
    const toolbar = screen.getByRole('toolbar', { name: 'Selected rows' })
    expect(within(toolbar).getByText('3 selected')).toBeTruthy()
    fireEvent.click(within(toolbar).getByRole('button', { name: 'Clear' }))
    expect(onClear).toHaveBeenCalledOnce()
    fireEvent.click(within(toolbar).getByRole('button', { name: 'Export' }))
    expect(exportRows).toHaveBeenCalledOnce()
  })

  it.each([
    { name: 'a plain action', actions: [action('export', { label: 'Export' })] },
    { name: 'a danger action', actions: [action('delete', { label: 'Delete 1 customer', danger: true })] },
    { name: 'a menu action', actions: [action('change', { label: 'Change group', menu: [{ label: 'Move', onSelect: vi.fn() }] })] },
    { name: 'the More menu', actions: [1, 2, 3, 4, 5].map((index) => action(`more${index}`)) },
  ])('draws every button of $name at 36 px, the default size', ({ actions }) => {
    render(<RecordBulkBar count={2} busy={false} onClear={vi.fn()} actions={actions} />)
    const buttons = within(screen.getByRole('toolbar', { name: 'Selected rows' })).getAllByRole('button')
    expect(buttons.length).toBeGreaterThan(1)
    for (const button of buttons) {
      expect(button.className).toContain('h-9 min-h-9')
      expect(button.className).not.toContain('h-8')
    }
  })

  it('marks a quiet danger action in red and disables every action while busy', () => {
    render(<RecordBulkBar count={1} busy onClear={vi.fn()} actions={[action('delete', { label: 'Delete 1 customer', danger: true, onSelect: vi.fn() })]} />)
    const remove = screen.getByRole('button', { name: 'Delete 1 customer' })
    expect(remove.className).toContain('text-ws-red')
    expect(remove.hasAttribute('disabled')).toBe(true)
  })

  it('opens a menu for an action with choices, and picks one', () => {
    const pick = vi.fn()
    render(<RecordBulkBar count={2} busy={false} onClear={vi.fn()} actions={[action('change', { label: 'Change group', menu: [{ label: 'Move to retail', onSelect: pick }] })]} />)
    fireEvent.click(screen.getByRole('button', { name: 'Change group' }))
    const menu = screen.getByRole('menu', { name: 'Change group' })
    fireEvent.click(within(menu).getByRole('menuitem', { name: 'Move to retail' }))
    expect(pick).toHaveBeenCalledOnce()
    expect(screen.queryByRole('menu', { name: 'Change group' })).toBeNull()
  })

  it('puts the fifth action and later ones in More', () => {
    const later = vi.fn()
    const actions = [action('a'), action('b'), action('c'), action('d'), action('e', { label: 'Archive', onSelect: later })]
    render(<RecordBulkBar count={2} busy={false} onClear={vi.fn()} actions={actions} />)
    expect(screen.queryByRole('button', { name: 'Archive' })).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'More actions' }))
    fireEvent.click(within(screen.getByRole('menu', { name: 'More' })).getByRole('menuitem', { name: 'Archive' }))
    expect(later).toHaveBeenCalledOnce()
  })

  it('shows the note after the count when given', () => {
    render(<RecordBulkBar count={50} busy={false} onClear={vi.fn()} actions={[]} note={<span>Actions apply to this page only.</span>} />)
    expect(screen.getByText('Actions apply to this page only.')).toBeTruthy()
  })
})
