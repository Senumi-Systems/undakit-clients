// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { SavedEntry } from './InsightsPicker'
import { InsightsPicker } from './InsightsPicker'

const navigate = vi.hoisted(() => vi.fn())

vi.mock('@tanstack/react-router', () => ({ useNavigate: () => navigate }))

const saved: SavedEntry[] = [
  { id: 'a', name: 'Expenses by category', subLine: 'You · Expenses', needsFixing: false, search: { rt: 'Expense', report: 'a' } },
  { id: 'b', name: 'Stock moves by reason', subLine: 'Sales', needsFixing: true, search: { rt: 'StockMove', report: 'b' } },
]

beforeEach(() => { navigate.mockClear() })
afterEach(() => { cleanup() })

function openPicker(entries: SavedEntry[] = saved, currentKey = 'explore') {
  render(<InsightsPicker title="Explore" currentKey={currentKey} reports={[]} saved={entries} />)
  fireEvent.click(screen.getByRole('button', { name: 'Report: Explore' }))
}

describe('report picker: saved reports', () => {
  it('shows the group with each report’s line, and marks one that needs fixing', () => {
    openPicker()
    const group = screen.getByRole('group', { name: 'Saved reports' })
    expect(group.textContent).toContain('You · Expenses')
    expect(group.textContent).toContain('Sales · needs fixing')
  })

  it('filters saved reports by name as the search is typed', () => {
    openPicker()
    fireEvent.change(screen.getByRole('searchbox', { name: 'Search reports' }), { target: { value: 'stock' } })
    expect(screen.getByRole('option', { name: /Stock moves by reason/ })).toBeTruthy()
    expect(screen.queryByRole('option', { name: /Expenses by category/ })).toBeNull()
  })

  it('opens the picked report with its search and ticks the open one', () => {
    openPicker(saved, 'report:a')
    expect(screen.getByRole('option', { name: /Expenses by category/ }).getAttribute('aria-selected')).toBe('true')
    fireEvent.click(screen.getByRole('option', { name: /Stock moves by reason/ }))
    expect(navigate).toHaveBeenCalledWith({ to: '/workspace/insights/explore', search: { rt: 'StockMove', report: 'b' } })
  })

  it('leaves the group out when there are no saved reports', () => {
    openPicker([])
    expect(screen.queryByRole('group', { name: 'Saved reports' })).toBeNull()
  })
})
