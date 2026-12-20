// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { ExploreRecordType } from '@/lib/api/explore'
import { RecordCards } from './RecordCards'

afterEach(cleanup)

const LONG_NAME = 'Supplier purchase order returns and credit notes for the wholesale side of the shop'
const LONG_DESCRIPTION = 'Every goods receipt, return, damaged stock write-off and supplier credit note booked against a purchase order this year, with the item, quantity, unit cost and the person who approved it'
const record = (label: string, description: string): ExploreRecordType => ({
  record_type: label.toLowerCase(), label, description, time_field: 'date', measures: [], dimensions: [],
})

describe('RecordCards', () => {
  it.each([
    { name: 'short name and description', label: 'Sales', description: 'Every sale at the till' },
    { name: 'very long name', label: LONG_NAME, description: 'Money paid out' },
    { name: 'very long description', label: 'Expenses', description: LONG_DESCRIPTION },
    { name: 'very long name and description', label: LONG_NAME, description: LONG_DESCRIPTION },
  ])('$name: the card keeps its text, wraps it, clamps the description to two lines and has no fixed height', ({ label, description }) => {
    render(<RecordCards records={[record(label, description)]} onPick={() => undefined} />)
    const name = screen.getByText(label)
    const text = screen.getByText(description)
    const card = name.closest('button') ?? name
    expect(name.className).toContain('break-words')
    expect(name.className).toContain('font-semibold')
    expect(name.className).toContain('text-sm')
    expect(text.className).toContain('line-clamp-2')
    expect(text.className).toContain('text-xs')
    expect(card.className).toMatch(/\bh-auto\b/)
    expect(card.className).not.toMatch(/(^|\s)h-(8|9|11|12)(\s|$)/)
    expect(card.className).toContain('min-w-0')
  })

  it('lays out two columns on a phone and reports the picked record', () => {
    const onPick = vi.fn()
    const picked = record('Customers', 'People who buy on account')
    const { container } = render(<RecordCards records={[picked]} onPick={onPick} />)
    expect(container.querySelector('.grid')?.className).toContain('grid-cols-2')
    fireEvent.click(screen.getByRole('button', { name: /Customers/ }))
    expect(onPick).toHaveBeenCalledWith(picked)
  })
})
