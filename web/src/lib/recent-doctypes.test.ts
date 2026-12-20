import { afterEach, describe, expect, it, vi } from 'vitest'

describe('recent doctypes with unavailable storage', () => {
  afterEach(() => vi.unstubAllGlobals())

  it('keeps recents and favorites usable for the current session', async () => {
    vi.stubGlobal('localStorage', {
      getItem: () => { throw new Error('storage denied') },
      setItem: () => { throw new Error('storage denied') },
    })
    const recent = await import('./recent-doctypes')
    const item = { name: 'Invoice', label: 'Invoice' }
    expect(() => recent.recordDoctypeVisit(item)).not.toThrow()
    expect(recent.getRecentDoctypes()).toEqual([item])
    expect(recent.toggleFavorite(item)).toBe(true)
    expect(recent.isFavorite('Invoice')).toBe(true)
    expect(recent.toggleFavorite(item)).toBe(false)
    expect(recent.isFavorite('Invoice')).toBe(false)
  })
})
