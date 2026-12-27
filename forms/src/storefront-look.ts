export type StorefrontLook = 'clean' | 'warm' | 'bold'

export const defaultBrandColor = '#0F0F12'
/** Ready-made brand colours, so owners do not need a colour picker. */
export const shopColors = [
  { name: 'Black', value: defaultBrandColor },
  { name: 'Green', value: '#1F6F43' },
  { name: 'Blue', value: '#1D4ED8' },
  { name: 'Red', value: '#B3261E' },
  { name: 'Orange', value: '#C2571A' },
  { name: 'Pink', value: '#F7B5C8' },
]
export const storefrontLooks: Array<{ id: StorefrontLook; name: string; description: string }> = [
  { id: 'clean', name: 'Clean', description: 'White, with a simple modern font.' },
  { id: 'warm', name: 'Warm', description: 'Cream, with classic heading letters.' },
  { id: 'bold', name: 'Bold', description: 'Your colour up front, modern font.' },
]

/** Shops published before looks existed, or with an unknown value, keep the original design. */
export function storefrontLook(value: unknown): StorefrontLook {
  return storefrontLooks.find((look) => look.id === value)?.id || 'clean'
}

export type HeadingFont = 'modern' | 'classic'
export const headingFonts: Array<{ id: HeadingFont; name: string }> = [{ id: 'modern', name: 'Modern' }, { id: 'classic', name: 'Classic' }]
const lookFont = (look: StorefrontLook): HeadingFont => look === 'warm' ? 'classic' : 'modern'

/** Shops that never chose a heading font keep the one that comes with their look. */
export function headingFont(value: unknown, look: unknown): HeadingFont {
  return headingFonts.find((font) => font.id === value)?.id || lookFont(storefrontLook(look))
}

/** A new look brings its own heading font, unless the owner picked a different one. */
export function applyLook<T extends { look: StorefrontLook; heading_font: HeadingFont }>(shop: T, look: StorefrontLook): T {
  if (shop.look === look) return shop
  return { ...shop, look, heading_font: shop.heading_font === lookFont(shop.look) ? lookFont(look) : shop.heading_font }
}

type RGB = [number, number, number]
const ink: RGB = [15, 15, 18]
const white: RGB = [255, 255, 255]
const readableContrast = 4.5
// Brand text sits on tinted and cream surfaces, which are darker than white.
const brandTextContrast = 5.5

function parseColor(value: unknown): RGB | null {
  const match = typeof value === 'string' && /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(value.trim())
  return match ? [parseInt(match[1], 16), parseInt(match[2], 16), parseInt(match[3], 16)] : null
}
const toHex = (color: RGB) => `#${color.map((channel) => Math.round(channel).toString(16).padStart(2, '0')).join('')}`.toUpperCase()
const luminance = (color: RGB) => {
  const [red, green, blue] = color.map((channel) => {
    const value = channel / 255
    return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4
  })
  return 0.2126 * red + 0.7152 * green + 0.0722 * blue
}
export function contrast(left: string, right: string): number {
  const values = [luminance(parseColor(left) || ink), luminance(parseColor(right) || ink)].sort((a, b) => b - a)
  return (values[0] + 0.05) / (values[1] + 0.05)
}

/**
 * Colours derived from the shop's brand colour, so any choice stays readable:
 * `onBrand` is text on a brand-coloured button, `brandInk` is brand-coloured
 * text on a light surface (darkened only when the brand colour is too pale).
 */
export function brandColors(value: unknown): { brand: string; onBrand: string; brandInk: string } {
  const color = parseColor(value) || ink
  const brand = toHex(color)
  let text = color
  for (let step = 0; step < 20 && contrast(toHex(text), toHex(white)) < brandTextContrast; step += 1) text = text.map((channel) => channel * 0.9) as RGB
  return { brand, onBrand: contrast(brand, toHex(white)) >= readableContrast ? '#FFFFFF' : '#000000', brandInk: toHex(text) }
}

export function storefrontPageProps(store: { look?: string; heading_font?: string; primary_color?: string } | null) {
  const { brand, onBrand, brandInk } = brandColors(store?.primary_color)
  return {
    className: `hoja-page hoja-look-${storefrontLook(store?.look)} hoja-font-${headingFont(store?.heading_font, store?.look)}`,
    style: { '--hoja-brand': brand, '--hoja-on-brand': onBrand, '--hoja-brand-ink': brandInk, '--hoja-brand-contrast': onBrand, '--hoja-brand-soft': `color-mix(in srgb, ${brand} 10%, white)`, '--hoja-brand-footer': `color-mix(in srgb, ${brandInk} 82%, #101114)` } as Record<string, string>,
  }
}
