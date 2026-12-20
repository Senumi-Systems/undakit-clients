// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { RecordCardGrid, RecordCardsSkeleton, type RecordCardModel } from './RecordCardGrid'

afterEach(() => cleanup())

function checkSlot(name: string): HTMLElement {
  return screen.getByRole('checkbox', { name }).closest<HTMLElement>('[data-card-check]')!
}

const cards: RecordCardModel[] = [
  { name: 'C-1', title: 'Grace Wanjiku', initials: 'GW', facts: ['0712 XXX XXX', 'Retail'], amount: 'KES 2,728', badge: <span>Owes</span> },
  { name: 'C-2', title: 'Peter Mwangi', initials: 'PM', facts: ['0722 XXX XXX'] },
]

function renderGrid(overrides: Partial<Parameters<typeof RecordCardGrid>[0]> = {}) {
  const props = { cards, selected: new Set<string>(), openName: null, focusedIndex: 0, onOpen: vi.fn(), onToggle: vi.fn(), onFocusCard: vi.fn(), ...overrides }
  render(<RecordCardGrid {...props} />)
  return props
}

describe('RecordCardGrid', () => {
  it('shows each card with its title, facts, badge and amount, in a grid that wraps to one column on phones', () => {
    renderGrid()
    const list = screen.getByRole('list', { name: 'Records' })
    expect(list.className).toContain('grid-cols-[repeat(auto-fill,minmax(230px,1fr))]')
    expect(list.className).toContain('@max-[760px]/ws:grid-cols-1')
    const first = within(list).getAllByRole('listitem')[0]
    expect(within(first).getByRole('button', { name: 'Grace Wanjiku' })).toBeTruthy()
    expect(first.textContent).toContain('0712 XXX XXX, Retail')
    expect(first.textContent).toContain('Owes')
    expect(first.textContent).toContain('KES 2,728')
  })

  it('opens the record when its title is pressed', () => {
    const { onOpen } = renderGrid()
    fireEvent.click(screen.getByRole('button', { name: 'Peter Mwangi' }))
    expect(onOpen).toHaveBeenCalledWith('C-2')
  })

  it('selects a card from its checkbox and leaves the title alone', () => {
    const { onToggle, onOpen } = renderGrid()
    fireEvent.click(screen.getByRole('checkbox', { name: 'Select Grace Wanjiku' }))
    expect(onToggle).toHaveBeenCalledWith('C-1', true)
    expect(onOpen).not.toHaveBeenCalled()
  })

  it('space on a title toggles its selection, as on a table row', () => {
    const { onToggle } = renderGrid({ selected: new Set(['C-2']) })
    fireEvent.keyDown(screen.getByRole('button', { name: 'Peter Mwangi' }), { key: ' ' })
    expect(onToggle).toHaveBeenCalledWith('C-2', false)
  })

  it('keeps every checkbox in place and draws it only on hover, focus or while a card is selected', () => {
    renderGrid()
    const slot = checkSlot('Select Grace Wanjiku')
    expect(slot.className).toContain('opacity-0')
    expect(slot.closest('[role=listitem]')?.className).toContain('focus-within:[&_[data-card-check]]:opacity-100')
    expect(slot.closest('[role=listitem]')?.className).toContain('hover:[&_[data-card-check]]:opacity-100')
  })

  it('shows the checkboxes of every card once any card is selected', () => {
    renderGrid({ selected: new Set(['C-2']) })
    expect(checkSlot('Select Grace Wanjiku').className).toContain('opacity-100')
    expect(checkSlot('Select Peter Mwangi').className).toContain('opacity-100')
  })

  it('gives the card rows the designed 36 px header and 22 px badge row', () => {
    renderGrid()
    const first = screen.getAllByRole('listitem')[0]
    expect(screen.getByRole('button', { name: 'Grace Wanjiku' }).className).toContain('leading-[18px]')
    expect(first.querySelector('[class*="h-[22px]"]')).toBeTruthy()
  })

  it('marks selected and open cards and the keyboard card', () => {
    renderGrid({ selected: new Set(['C-1']), openName: 'C-2', focusedIndex: 1 })
    const [first, second] = screen.getAllByRole('listitem')
    expect(first.className).toContain('bg-ws-sel')
    expect(second.className).toContain('bg-ws-focus-row')
    expect(second.className).toContain('shadow-[inset_3px_0_0_var(--ws-accent)]')
  })

  it('renders the card placeholders as a status region for a first load', () => {
    render(<RecordCardsSkeleton label="customers" count={3} />)
    const region = screen.getByRole('status', { name: 'Loading customers…' })
    expect(region.querySelectorAll('[data-skel]').length).toBeGreaterThan(0)
  })
})
