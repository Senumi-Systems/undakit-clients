// @vitest-environment jsdom
import { useState } from 'react'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { CommandPalette, EMPTY_TEXT, PLACEHOLDER, type CommandGroup, type CommandItem } from './command-palette'

afterEach(() => cleanup())

// Drawn order: Actions, Recent (no query), Pages, Records (query only, after Pages).
function groupsFor(query: string, on: (id: string) => void): CommandGroup[] {
  const row = (id: string, label: string, detail?: string): CommandItem => ({ id, label, detail, onSelect: () => on(id) })
  const all: CommandGroup[] = [
    { label: 'Actions', items: [row('new-sale', 'New sale', 'in Sales'), row('new-customer', 'New customer', 'in Customers')] },
    { label: 'Recent', items: [row('recent-grace', 'Grace Wanjiku', 'Customer')] },
    { label: 'Pages', items: [row('approvals', 'Approvals'), row('customers', 'Customers')] },
    { label: 'Records', items: [row('rec-grace', 'Grace Wanjiku', 'Customer'), row('rec-s', 'S-0425', 'Sale')] },
  ]
  const q = query.trim().toLowerCase()
  return all
    .filter((group) => (q ? group.label !== 'Recent' : group.label !== 'Records'))
    .map((group) => ({ ...group, items: group.items.filter((item) => `${item.label} ${item.detail ?? ''}`.toLowerCase().includes(q)) }))
    .filter((group) => group.items.length > 0)
}

function Harness({ on = () => {}, onOpenChange = () => {}, startOpen = true }: { on?: (id: string) => void; onOpenChange?: (open: boolean) => void; startOpen?: boolean }) {
  const [open, setOpen] = useState(startOpen)
  const [query, setQuery] = useState('')
  return (
    <>
      <button type="button" onClick={() => setOpen(true)}>Open palette</button>
      <CommandPalette
        open={open}
        onOpenChange={(next) => {
          setOpen(next)
          onOpenChange(next)
        }}
        query={query}
        onQueryChange={setQuery}
        groups={groupsFor(query, on)}
      />
    </>
  )
}

const input = () => screen.getByRole('combobox') as HTMLInputElement
const activeText = () => document.getElementById(input().getAttribute('aria-activedescendant') ?? '')?.textContent

describe('CommandPalette', () => {
  it('is a combobox over a listbox with the design copy and focus in the field', () => {
    render(<Harness />)
    expect(input().getAttribute('placeholder')).toBe(PLACEHOLDER)
    expect(input().getAttribute('aria-controls')).toBe(screen.getByRole('listbox').id)
    expect(document.activeElement).toBe(input())
    expect(activeText()).toContain('New sale')
  })

  it('groups carry their labels as group names', () => {
    render(<Harness />)
    expect(screen.getByRole('group', { name: 'Actions' })).toBeTruthy()
    expect(screen.getByRole('group', { name: 'Recent' })).toBeTruthy()
    expect(screen.getByRole('group', { name: 'Pages' })).toBeTruthy()
  })

  it.each([
    { name: 'the placeholder is the drawn copy', text: 'Type a page, a name, or what you want to do', query: '' },
  ])('$name', ({ text, query }) => {
    expect(PLACEHOLDER).toBe(text)
    render(<Harness />)
    if (query) fireEvent.change(input(), { target: { value: query } })
    expect(input().getAttribute('placeholder')).toBe(text)
  })

  it.each([
    { name: 'no query: Actions, Recent, Pages', query: '', order: ['Actions', 'Recent', 'Pages'] },
    { name: 'a query: Records come after Pages', query: 'cus', order: ['Actions', 'Pages', 'Records'] },
  ])('$name', ({ query, order }) => {
    render(<Harness />)
    if (query) fireEvent.change(input(), { target: { value: query } })
    expect(screen.getAllByRole('group').map((group) => group.getAttribute('aria-label'))).toEqual(order)
  })

  it('the panel is a 16 px radius card inset 16 px from the phone edge', () => {
    render(<Harness />)
    const panel = screen.getByRole('dialog', { name: 'Command palette' })
    expect(panel.className).toContain('rounded-[16px]')
    expect(screen.getByRole('dialog', { name: 'Command palette' }).parentElement?.className).toContain('max-tablet:px-4')
  })

  it.each([
    { name: 'ArrowDown moves to the next row', keys: ['ArrowDown'], active: 'New customer' },
    { name: 'ArrowUp wraps to the last row', keys: ['ArrowUp'], active: 'Customers' },
    { name: 'three ArrowDowns reach Pages past Recent', keys: ['ArrowDown', 'ArrowDown', 'ArrowDown'], active: 'Approvals' },
  ])('$name', ({ keys, active }) => {
    render(<Harness />)
    for (const key of keys) fireEvent.keyDown(input(), { key })
    expect(activeText()).toContain(active)
    expect(screen.getByRole('option', { selected: true }).textContent).toContain(active)
  })

  it('Enter runs the active row and closes', () => {
    const on = vi.fn()
    const onOpenChange = vi.fn()
    render(<Harness on={on} onOpenChange={onOpenChange} />)
    fireEvent.keyDown(input(), { key: 'ArrowDown' })
    fireEvent.keyDown(input(), { key: 'Enter' })
    expect(on).toHaveBeenCalledWith('new-customer')
    expect(onOpenChange).toHaveBeenLastCalledWith(false)
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it('a click runs the row and closes', () => {
    const on = vi.fn()
    render(<Harness on={on} />)
    fireEvent.click(screen.getByRole('option', { name: /Approvals/ }))
    expect(on).toHaveBeenCalledWith('approvals')
  })

  it('Escape closes without running anything', () => {
    const on = vi.fn()
    const onOpenChange = vi.fn()
    render(<Harness on={on} onOpenChange={onOpenChange} />)
    fireEvent.keyDown(input(), { key: 'Escape' })
    expect(on).not.toHaveBeenCalled()
    expect(onOpenChange).toHaveBeenLastCalledWith(false)
  })

  it('typing filters on each keystroke and moves the active row back to the first', () => {
    render(<Harness />)
    fireEvent.keyDown(input(), { key: 'ArrowDown' })
    fireEvent.change(input(), { target: { value: 'app' } })
    expect(screen.queryByRole('option', { name: /New sale/ })).toBeNull()
    expect(activeText()).toContain('Approvals')
  })

  it.each([
    { name: 'shows the empty line when a query matches nothing', query: 'zzz', shown: true },
    { name: 'shows no empty line for an empty query', query: '', shown: false },
  ])('$name', ({ query, shown }) => {
    render(<Harness />)
    if (query) fireEvent.change(input(), { target: { value: query } })
    expect(screen.queryByText(EMPTY_TEXT) !== null).toBe(shown)
  })

  it('returns focus to the opener when it closes', () => {
    render(<Harness startOpen={false} />)
    const opener = screen.getByRole('button', { name: 'Open palette' })
    opener.focus()
    fireEvent.click(opener)
    expect(document.activeElement).toBe(input())
    fireEvent.keyDown(input(), { key: 'Escape' })
    expect(document.activeElement).toBe(opener)
  })
})
