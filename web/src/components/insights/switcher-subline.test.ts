import { describe, expect, it } from 'vitest'
import type { DashboardDefinition } from '@/lib/api/insights'
import { switcherSubLine } from './insights-model'

const dashboard = (name: string, pack?: string): DashboardDefinition => ({ name, label: name, pack, default_range: 'today', tiles: [], charts: [] })
const saved = { id: 'r1', subLine: 'Wanjiru K. · Expenses' }

describe('switcherSubLine', () => {
  it.each([
    { name: 'a dashboard names its kind and pack', key: 'shop', want: 'Dashboard · Selling pack' },
    { name: 'a dashboard without a pack says only its kind', key: 'stock', want: 'Dashboard' },
    { name: 'Explore is named', key: 'explore', want: 'Explore' },
  ])('$name', ({ key, want }) => {
    const reports = [dashboard('shop', 'Selling'), dashboard('stock')]
    expect(switcherSubLine(key, reports, [saved])).toBe(want)
  })

  it('a saved report shows its owner and record type', () => {
    expect(switcherSubLine(`report:${saved.id}`, [], [saved])).toBe('Wanjiru K. · Expenses')
  })
})
