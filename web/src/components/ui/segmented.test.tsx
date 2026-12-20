// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { useState } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { SegmentedControl, type SegmentedOption } from './segmented'

afterEach(() => cleanup())

const months: SegmentedOption<string>[] = [{ value: 'month', label: 'Month' }, { value: 'week', label: 'Week' }, { value: 'day', label: 'Day' }]

function Harness({ options = months, initial = 'month', onChange = () => undefined }: { options?: SegmentedOption<string>[]; initial?: string; onChange?: (value: string) => void }) {
  const [value, setValue] = useState(initial)
  return <SegmentedControl label="View" options={options} value={value} onChange={(next) => { setValue(next); onChange(next) }} />
}

const radios = () => screen.getAllByRole('radio')

describe('SegmentedControl roles and selection', () => {
  it('is a radiogroup with a label, each segment a radio with aria-checked', () => {
    render(<Harness />)
    expect(screen.getByRole('radiogroup', { name: 'View' })).toBeTruthy()
    expect(radios().map((radio) => radio.getAttribute('aria-checked'))).toEqual(['true', 'false', 'false'])
  })

  it.each([
    { name: 'selected segment is raised paper with a shade shadow', index: 0, has: ['bg-ws-paper', 'shadow-[0_1px_2px_var(--ws-shade-2)]'] },
    { name: 'unselected segment is transparent', index: 1, has: ['bg-transparent'], hasNot: ['shadow-[0_1px_2px_var(--ws-shade-2)]'] },
  ])('$name', ({ index, has, hasNot = [] }) => {
    render(<Harness />)
    const classes = radios()[index].className
    for (const token of has) expect(classes).toContain(token)
    for (const token of hasNot) expect(classes).not.toContain(token)
  })

  it('segments are 32 px, 44 px on touch, and the crossfade is 120 ms', () => {
    render(<Harness />)
    const classes = radios()[0].className
    expect(classes).toContain('min-h-8')
    expect(classes).toContain('touch:min-h-11')
    expect(classes).toContain('background-color_120ms')
    expect(classes).toContain('motion-reduce:transition-none')
  })

  it('clicking a segment selects it and calls onChange', () => {
    const onChange = vi.fn()
    render(<Harness onChange={onChange} />)
    fireEvent.click(screen.getByRole('radio', { name: 'Week' }))
    expect(onChange).toHaveBeenCalledWith('week')
    expect(radios()[1].getAttribute('aria-checked')).toBe('true')
  })
})

describe('SegmentedControl keyboard', () => {
  it('roving tabindex: only the checked segment is tabbable', () => {
    render(<Harness initial="week" />)
    expect(radios().map((radio) => radio.tabIndex)).toEqual([-1, 0, -1])
  })

  it.each([
    { key: 'ArrowRight', from: 'month', to: 'week' },
    { key: 'ArrowDown', from: 'month', to: 'week' },
    { key: 'ArrowLeft', from: 'month', to: 'day' },
    { key: 'ArrowUp', from: 'week', to: 'month' },
  ])('$key moves and selects from $from to $to', ({ key, from, to }) => {
    const onChange = vi.fn()
    render(<Harness initial={from} onChange={onChange} />)
    fireEvent.keyDown(screen.getByRole('radiogroup'), { key })
    expect(onChange).toHaveBeenLastCalledWith(to)
    expect(document.activeElement).toBe(screen.getByRole('radio', { name: to === 'month' ? 'Month' : to === 'week' ? 'Week' : 'Day' }))
  })

  it('Home and End select the first and last segment', () => {
    const onChange = vi.fn()
    render(<Harness initial="week" onChange={onChange} />)
    fireEvent.keyDown(screen.getByRole('radiogroup'), { key: 'End' })
    expect(onChange).toHaveBeenLastCalledWith('day')
    fireEvent.keyDown(screen.getByRole('radiogroup'), { key: 'Home' })
    expect(onChange).toHaveBeenLastCalledWith('month')
  })

  it('wraps from the last segment back to the first', () => {
    const onChange = vi.fn()
    render(<Harness initial="day" onChange={onChange} />)
    fireEvent.keyDown(screen.getByRole('radiogroup'), { key: 'ArrowRight' })
    expect(onChange).toHaveBeenLastCalledWith('month')
  })
})

describe('SegmentedControl icon-only segments and layout', () => {
  it('an icon-only segment takes its ariaLabel as name and tooltip', () => {
    const options: SegmentedOption<string>[] = [{ value: 'comfortable', label: <span>icon</span>, ariaLabel: 'Comfortable' }, { value: 'compact', label: <span>icon</span>, ariaLabel: 'Compact' }]
    render(<Harness options={options} initial="compact" />)
    const compact = screen.getByRole('radio', { name: 'Compact' })
    expect(compact.getAttribute('title')).toBe('Compact')
    expect(compact.getAttribute('aria-checked')).toBe('true')
  })

  it('fullWidth stretches the track and each segment', () => {
    render(<SegmentedControl label="View" options={months} value="month" onChange={() => undefined} fullWidth />)
    expect(screen.getByRole('radiogroup').className).toContain('w-full')
    expect(radios()[0].className).toContain('flex-1')
  })
})
