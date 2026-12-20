import { describe, expect, it } from 'vitest'
import { contrastRatio, generateTenantPalette, readableForeground } from './tenant-palette'

describe('tenant palette generation', () => {
  it('creates a restrained palette from a single brand seed', () => {
    const palette = generateTenantPalette('#f97316')
    expect(palette.primary).toBe('#f97316')
    expect(palette.chart).toHaveLength(5)
    expect(palette.accent).not.toBe(palette.primary)
    expect(palette.background).toBe('#f8fafc')
  })

  it.each(['#ffffff', '#f97316', '#334155', '#0f766e', '#111827'])('chooses readable text for %s', (background) => {
    const foreground = readableForeground(background)
    expect(contrastRatio(background, foreground)).toBeGreaterThanOrEqual(4.5)
  })

  it('falls back safely for invalid input', () => {
    const palette = generateTenantPalette('not-a-color')
    expect(palette.primary).toBe('#334155')
    expect(contrastRatio(palette.primary, palette.primaryForeground)).toBeGreaterThanOrEqual(4.5)
  })
})
