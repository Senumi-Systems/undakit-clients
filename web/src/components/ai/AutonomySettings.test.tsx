// @vitest-environment jsdom
import { cleanup, render, screen, within } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { AutonomySettings } from './AutonomySettings'
import { autonomyKinds, type AutonomyLevel } from './autonomy-model'

afterEach(cleanup)

describe('AutonomySettings', () => {
  it('shows one row per kind with its default level as a pill and no radio buttons', () => {
    render(<AutonomySettings />)
    const card = screen.getByRole('region', { name: 'Autonomy' })
    expect(within(card).getByText('Owner only. Shown on every plan as a pill.')).toBeTruthy()
    expect(within(card).queryAllByRole('radio')).toHaveLength(0)
    expect(card.querySelectorAll('li')).toHaveLength(autonomyKinds.length)
    for (const kind of autonomyKinds) {
      const row = within(card).getByText(kind.label).closest('li') as HTMLElement
      expect(within(row).getByText(defaultLabel(kind.defaultLevel))).toBeTruthy()
    }
  })

  it.each<[AutonomyLevel, string, string]>([
    ['do_and_report', 'Do and report', 'bg-ws-success-tint'],
    ['ask_first', 'Ask first', 'bg-ws-amber-tint'],
    ['suggest_only', 'Suggest only', 'bg-ws-info-tint'],
    ['never', 'Never', 'bg-ws-red-tint'],
  ])('shows %s as "%s" in the %s tone', (level, text, tone) => {
    render(<AutonomySettings levels={{ delete: level }} />)
    const row = screen.getByText('Delete anything').closest('li') as HTMLElement
    const pill = within(row).getByText(text)
    expect(pill.className).toContain(tone)
  })

  it('explains the four levels in one line under the list', () => {
    render(<AutonomySettings />)
    expect(screen.getByText(/Do and report: does it and tells you · Ask first: waits for your OK/)).toBeTruthy()
  })
})

function defaultLabel(level: AutonomyLevel) {
  return { do_and_report: 'Do and report', ask_first: 'Ask first', suggest_only: 'Suggest only', never: 'Never' }[level]
}
