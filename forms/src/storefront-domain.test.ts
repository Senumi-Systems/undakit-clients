import { describe, expect, it } from 'vitest'
import { storefrontProductPath, storefrontProductSlug } from './storefront-domain'

describe('storefront product URLs', () => {
  it('uses a readable merchant name and a stable product id', () => {
    const slug = storefrontProductSlug('prod_42', '', 'Café & tea bundle')
    expect(slug).toBe('cafe-tea-bundle--prod_42')
    expect(storefrontProductPath('prod_42', '', 'Café & tea bundle')).toBe('/products/cafe-tea-bundle--prod_42')
  })

  it('uses an explicit product slug and keeps duplicate names unique by id', () => {
    expect(storefrontProductSlug('prod_a', 'iced-tea', 'Iced tea')).toBe('iced-tea--prod_a')
    expect(storefrontProductSlug('prod_b', 'iced-tea', 'Iced tea')).toBe('iced-tea--prod_b')
  })

  it('falls back to the stable product id when a name has no URL-safe characters', () => {
    expect(storefrontProductSlug('prod_42', '', '🍵')).toBe('product--prod_42')
  })
})
