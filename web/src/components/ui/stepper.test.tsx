// @vitest-environment jsdom
import { cleanup, render, screen, within } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { Stepper } from './stepper'

const STEPS = ['Choose a file', 'Match columns', 'Check rows', 'Import'] as const
const labelOf = (item: HTMLElement) => item.querySelector('span:last-child')?.textContent

afterEach(cleanup)

describe('Stepper', () => {
  it.each([
    [0, [], ['Choose a file']],
    [1, ['Choose a file'], ['Match columns']],
    [3, ['Choose a file', 'Match columns', 'Check rows'], ['Import']],
  ])('at step %i ticks the earlier steps and marks the current one', (current, done, active) => {
    render(<Stepper label="Import steps" steps={STEPS} current={current} />)
    const list = screen.getByRole('list', { name: 'Import steps' })
    const items = within(list).getAllByRole('listitem')
    expect(items).toHaveLength(STEPS.length)
    expect(items.filter((item) => item.getAttribute('aria-current') === 'step').map(labelOf)).toEqual(active)
    for (const step of done) expect(items.find((item) => labelOf(item) === step)?.querySelector('svg')).not.toBeNull()
    expect(items.filter((item) => item.querySelector('svg')).length).toBe(done.length)
  })

  it('is not interactive: no buttons or links inside', () => {
    render(<Stepper label="Import steps" steps={STEPS} current={1} />)
    expect(screen.getByRole('list', { name: 'Import steps' }).querySelectorAll('button, a')).toHaveLength(0)
  })

  it('draws the current step filled in ink and the rest in surface tones', () => {
    render(<Stepper label="Import steps" steps={STEPS} current={1} />)
    const [first, second] = within(screen.getByRole('list')).getAllByRole('listitem')
    expect(second!.className).toContain('bg-ws-ink')
    expect(first!.className).toContain('bg-ws-surface-2')
  })
})
