import { describe, expect, it } from 'vitest'
import { autonomyKinds, autonomyLevels } from './autonomy-model'

describe('autonomy defaults', () => {
  it.each([
    ['read', 'do_and_report'],
    ['draft', 'do_and_report'],
    ['suggest-prices', 'suggest_only'],
    ['send', 'ask_first'],
    ['write', 'ask_first'],
    ['prices', 'suggest_only'],
    ['payments', 'ask_first'],
    ['delete', 'never'],
  ])('%s defaults to %s', (id, level) => {
    expect(autonomyKinds.find((kind) => kind.id === id)?.defaultLevel).toBe(level)
  })

  it('offers the four levels in drawn order', () => {
    expect(autonomyLevels.map((level) => level.label)).toEqual(['Do and report', 'Ask first', 'Suggest only', 'Never'])
  })
})
