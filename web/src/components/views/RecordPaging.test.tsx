// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { RecordPaging, RecordSelectAllBar } from './RecordPaging'
import { pickOption } from '@/test/select-field'

afterEach(() => cleanup())

describe('RecordPaging range', () => {
  it.each([
    [1, 50, 50, 12480, '1 to 50 of 12,480'],
    [2, 50, 50, 12480, '51 to 100 of 12,480'],
    [250, 50, 30, 12480, '12,451 to 12,480 of 12,480'],
    [1, 50, 2, 120, '1 to 2 of 120'],
  ])('page %i of %i-row pages showing %i rows of %i', (page, pageSize, shown, total, text) => {
    render(<RecordPaging page={page} pageSize={pageSize} shown={shown} total={total} onPage={vi.fn()} onPageSize={vi.fn()} />)
    expect(screen.getByText(text)).toBeTruthy()
  })

  it('has no page controls when everything fits on one page', () => {
    render(<RecordPaging page={1} pageSize={50} shown={12} total={12} onPage={vi.fn()} onPageSize={vi.fn()} />)
    expect(screen.queryByRole('navigation', { name: 'Records pagination' })).toBeNull()
  })

  it('hides rows per page on phones and offers 50, 100 and 200', () => {
    render(<RecordPaging page={1} pageSize={50} shown={50} total={12480} onPage={vi.fn()} onPageSize={vi.fn()} />)
    const select = screen.getByRole('combobox', { name: 'Rows per page' })
    fireEvent.click(select)
    expect(screen.getAllByRole('option').map((option) => option.textContent)).toEqual(['50', '100', '200'])
    expect(select.closest('label')?.className).toContain('@max-[760px]/ws:hidden')
  })
})

describe('RecordPaging controls', () => {
  it.each([
    [1, 'Previous page', true],
    [3, 'Previous page', false],
    [3, 'Next page', true],
    [1, 'Next page', false],
  ])('on page %i, %s disabled is %s', (page, name, disabled) => {
    render(<RecordPaging page={page} pageSize={50} shown={50} total={120} onPage={vi.fn()} onPageSize={vi.fn()} />)
    expect((screen.getByRole('button', { name }) as HTMLButtonElement).disabled).toBe(disabled)
  })

  it.each([
    ['999', 3],
    ['0', 1],
    ['1', 1],
  ])('Enter with %s goes to page %i, clamped to the range', (typed, target) => {
    const onPage = vi.fn()
    render(<RecordPaging page={2} pageSize={50} shown={50} total={120} onPage={onPage} onPageSize={vi.fn()} />)
    const field = screen.getByRole('textbox', { name: 'Page number' })
    fireEvent.change(field, { target: { value: typed } })
    fireEvent.keyDown(field, { key: 'Enter' })
    expect(onPage).toHaveBeenCalledWith(target)
  })

  it('Enter on text that is not a number stays on the page', () => {
    const onPage = vi.fn()
    render(<RecordPaging page={2} pageSize={50} shown={50} total={120} onPage={onPage} onPageSize={vi.fn()} />)
    const field = screen.getByRole('textbox', { name: 'Page number' })
    fireEvent.change(field, { target: { value: 'abc' } })
    fireEvent.keyDown(field, { key: 'Enter' })
    expect(onPage).not.toHaveBeenCalled()
  })

  it('rows per page passes the chosen size as a number', () => {
    const onPageSize = vi.fn()
    render(<RecordPaging page={1} pageSize={50} shown={50} total={12480} onPage={vi.fn()} onPageSize={onPageSize} />)
    pickOption('Rows per page', '200')
    expect(onPageSize).toHaveBeenCalledWith(200)
  })
})

describe('RecordSelectAllBar', () => {
  it.each([
    [false, 'All 50 on this page are selected.', 'Select all 12,480 customers'],
    [true, 'All 12,480 customers are selected.', 'Clear selection'],
  ])('allMatching=%s reads "%s" with "%s"', (allMatching, text, action) => {
    render(<RecordSelectAllBar pageCount={50} total={12480} noun="customers" allMatching={allMatching} onSelectAll={vi.fn()} onClear={vi.fn()} />)
    expect(screen.getByRole('status').textContent).toContain(text)
    expect(screen.getByRole('button', { name: action })).toBeTruthy()
  })
})
