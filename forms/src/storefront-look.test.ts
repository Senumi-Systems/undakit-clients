import { afterEach, describe, expect, it, vi } from 'vitest'
import { applyLook, brandColors, contrast, headingFont, storefrontLook, storefrontPageProps } from './storefront-look'
import { storefrontImageUrl } from './storefront-files'
import { setResolvedStorefrontTenant } from './engine'

describe('storefront look', () => {
  it('keeps the original design for shops without a saved or known look', () => {
    expect(storefrontLook(undefined)).toBe('clean')
    expect(storefrontLook('neon')).toBe('clean')
    expect(storefrontPageProps(null)).toMatchObject({ className: 'hoja-page hoja-look-clean hoja-font-modern', style: { '--hoja-brand': '#0F0F12', '--hoja-on-brand': '#FFFFFF', '--hoja-brand-ink': '#0F0F12' } })
  })
  it('uses the font of the look until the owner chooses one', () => {
    expect([headingFont(undefined, 'warm'), headingFont('', 'bold'), headingFont('comic', 'clean')]).toEqual(['classic', 'modern', 'modern'])
    expect(headingFont('modern', 'warm')).toBe('modern')
    expect(applyLook({ look: 'clean', heading_font: 'modern' }, 'warm').heading_font).toBe('classic')
    expect(applyLook({ look: 'clean', heading_font: 'classic' }, 'bold').heading_font).toBe('classic')
    expect(applyLook({ look: 'warm', heading_font: 'modern' }, 'clean').heading_font).toBe('modern')
  })
  it('keeps white button text on dark colours and uses dark text on pale ones', () => {
    expect(brandColors('#1F6F43').onBrand).toBe('#FFFFFF')
    expect(brandColors('#FFE066').onBrand).toBe('#000000')
  })
  it('stays readable for every kind of brand colour', () => {
    const steps = ['00', '33', '66', '99', 'CC', 'FF']
    for (const red of steps) for (const green of steps) for (const blue of steps) {
      const { brand, onBrand, brandInk } = brandColors(`#${red}${green}${blue}`)
      expect(contrast(brand, onBrand)).toBeGreaterThanOrEqual(4.5)
      expect(contrast(brandInk, '#FBF6EC')).toBeGreaterThanOrEqual(4.5)
    }
  })
  it('falls back to the default colour for anything that is not a colour', () => {
    expect(brandColors('red;background:url(x)').brand).toBe('#0F0F12')
  })
})

afterEach(() => {
  vi.unstubAllGlobals()
  setResolvedStorefrontTenant('')
})

describe('storefront photos', () => {
  it('uses only the path of a same-host photo and rejects other hosts', () => {
    vi.stubGlobal('location', { origin: 'http://shop.test', host: 'shop.test', pathname: '/' })
    const path = '/s/shop/api/v1/public/files/sites/shop/files/cover.png'
    expect(storefrontImageUrl(`https://${location.host}${path}`)).toBe(path)
    expect(storefrontImageUrl(`https://elsewhere.example${path}`)).toBeUndefined()
  })

  it('uses the Engine-resolved tenant path for storefronts on custom domains', () => {
    vi.stubGlobal('location', { origin: 'https://shop.test', host: 'shop.test', pathname: '/' })
    setResolvedStorefrontTenant('site-custom')

    expect(storefrontImageUrl('sites/site-custom/files/2026/12/logo.png')).toBe('/s/site-custom/api/v1/public/files/sites/site-custom/files/2026/12/logo.png')
  })
})
