// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { DateRangeControl, type DateRangeControlProps } from './date-range'
import type { DateRange } from './date-range-model'

afterEach(() => cleanup())

const today = '2026-11-16'
const good: DateRange = { from: '2026-11-01', to: '2026-11-16', granularity: 'day', compare: true }

function renderControl(props: Partial<DateRangeControlProps> = {}) {
  const onChange = vi.fn()
  render(<DateRangeControl defaultRange={good} today={today} onChange={onChange} {...props} />)
  return onChange
}

const choose = async (name: string) => {
  await userEvent.setup().click(screen.getByRole('radio', { name }))
}

describe('DateRangeControl presets', () => {
  it.each([
    { name: 'Today', from: '2026-11-16', to: '2026-11-16', granularity: 'day' },
    { name: '7 days', from: '2026-11-10', to: '2026-11-16', granularity: 'day' },
    { name: '30 days', from: '2026-10-18', to: '2026-11-16', granularity: 'day' },
    { name: 'This month', from: '2026-11-01', to: '2026-11-16', granularity: 'day' },
  ])('$name reports $from to $to in $granularity, compare kept', async ({ name, from, to, granularity }) => {
    const onChange = renderControl({ defaultPreset: 'custom' })
    await choose(name)
    expect(onChange).toHaveBeenLastCalledWith({ from, to, granularity, compare: true })
  })

  it('the presets are the five segments of one group, Custom selected by default', () => {
    renderControl()
    const group = screen.getByRole('radiogroup', { name: 'Date range' })
    expect(within(group).getAllByRole('radio').map((radio) => radio.textContent)).toEqual(['Today', '7 days', '30 days', 'This month', 'Custom'])
    expect(within(group).getByRole('radio', { name: 'Custom' }).getAttribute('aria-checked')).toBe('true')
  })

  it('a preset hides the date fields; Custom shows them', async () => {
    renderControl({ defaultPreset: 'today' })
    expect(screen.queryByRole('button', { name: /^From/ })).toBeNull()
    await choose('Custom')
    expect(screen.getByRole('button', { name: /^From/ })).toBeTruthy()
    expect(screen.getByRole('button', { name: /^To/ })).toBeTruthy()
  })
})

describe('DateRangeControl compare', () => {
  it('the checkbox names the comparison and reports the same range with the new setting', async () => {
    const onChange = renderControl({ defaultPreset: 'today', defaultRange: { from: today, to: today, granularity: 'day', compare: true } })
    const compare = screen.getByRole('checkbox', { name: 'Compare with the period before' })
    expect((compare as HTMLInputElement).checked).toBe(true)
    await userEvent.setup().click(compare)
    expect(onChange).toHaveBeenLastCalledWith({ from: '2026-11-16', to: '2026-11-16', granularity: 'day', compare: false })
  })
})

describe('DateRangeControl custom validation', () => {
  it.each([
    { name: 'a missing start', from: '', to: '2026-11-16', error: 'Choose both dates.' },
    { name: 'end before start', from: '2026-11-01', to: '2026-10-20', error: 'The end date is before the start date.' },
    { name: 'more than a year', from: '2025-11-15', to: '2026-11-17', error: 'Choose up to one year.' },
  ])('$name shows its message and reports nothing', ({ from, to, error }) => {
    const onChange = renderControl({ defaultRange: { ...good, from, to } })
    expect(screen.getByRole('alert').textContent).toBe(error)
    expect(onChange).not.toHaveBeenCalled()
  })

  it('a usable custom range shows no message', () => {
    renderControl()
    expect(screen.queryByRole('alert')).toBeNull()
  })

  it('a preset clears the message and reports its range', async () => {
    const onChange = renderControl({ defaultRange: { ...good, from: '2026-11-01', to: '2026-10-20' } })
    expect(screen.getByRole('alert')).toBeTruthy()
    await choose('Today')
    expect(screen.queryByRole('alert')).toBeNull()
    expect(onChange).toHaveBeenLastCalledWith({ from: '2026-11-16', to: '2026-11-16', granularity: 'day', compare: true })
  })

  it('typing a date that makes the range invalid shows the message and holds the report', () => {
    const onChange = renderControl()
    fireEvent.click(screen.getByRole('button', { name: /^To/ }))
    fireEvent.change(screen.getByRole('textbox', { name: 'Type a date' }), { target: { value: '20/10/2026' } })
    expect(screen.getByRole('alert').textContent).toBe('The end date is before the start date.')
    expect(onChange).not.toHaveBeenCalled()
  })

  it('typing a valid end date reports the range with week granularity past 31 days', () => {
    const onChange = renderControl({ defaultRange: { ...good, from: '2026-09-01' } })
    fireEvent.click(screen.getByRole('button', { name: /^To/ }))
    fireEvent.change(screen.getByRole('textbox', { name: 'Type a date' }), { target: { value: '16/11/2026' } })
    expect(onChange).toHaveBeenLastCalledWith({ from: '2026-09-01', to: '2026-11-16', granularity: 'week', compare: true })
  })
})
