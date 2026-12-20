import type { TenantBranding } from '@/types/api'

export interface TenantPalette {
  primary: string
  primaryForeground: string
  accent: string
  accentForeground: string
  background: string
  foreground: string
  muted: string
  mutedForeground: string
  border: string
  card: string
  chart: string[]
}

const FALLBACK_PRIMARY = '#334155'

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value))
}

function parseHex(value: string): [number, number, number] | null {
  const match = value.trim().match(/^#([0-9a-f]{6})$/i)
  if (!match) return null
  return [0, 2, 4].map((offset) => Number.parseInt(match[1].slice(offset, offset + 2), 16)) as [number, number, number]
}

function toHex(value: number): string {
  return Math.round(clamp(value, 0, 255)).toString(16).padStart(2, '0')
}

function rgbToHsl([red, green, blue]: [number, number, number]): [number, number, number] {
  const r = red / 255
  const g = green / 255
  const b = blue / 255
  const max = Math.max(r, g, b)
  const min = Math.min(r, g, b)
  const lightness = (max + min) / 2
  if (max === min) return [0, 0, lightness]
  const delta = max - min
  const saturation = lightness > 0.5 ? delta / (2 - max - min) : delta / (max + min)
  let hue = max === r ? (g - b) / delta + (g < b ? 6 : 0) : max === g ? (b - r) / delta + 2 : (r - g) / delta + 4
  hue /= 6
  return [hue * 360, saturation, lightness]
}

function hslToHex(hue: number, saturation: number, lightness: number): string {
  const h = ((hue % 360) + 360) % 360 / 360
  const q = lightness < 0.5 ? lightness * (1 + saturation) : lightness + saturation - lightness * saturation
  const p = 2 * lightness - q
  const channel = (t: number) => {
    let value = t
    if (value < 0) value += 1
    if (value > 1) value -= 1
    if (value < 1 / 6) return p + (q - p) * 6 * value
    if (value < 1 / 2) return q
    if (value < 2 / 3) return p + (q - p) * (2 / 3 - value) * 6
    return p
  }
  return `#${toHex(channel(h + 1 / 3) * 255)}${toHex(channel(h) * 255)}${toHex(channel(h - 1 / 3) * 255)}`
}

function luminance(hex: string): number {
  const rgb = parseHex(hex) || parseHex(FALLBACK_PRIMARY)!
  const linear = rgb.map((channel) => {
    const value = channel / 255
    return value <= 0.03928 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4
  })
  return linear[0] * 0.2126 + linear[1] * 0.7152 + linear[2] * 0.0722
}

export function contrastRatio(first: string, second: string): number {
  const light = Math.max(luminance(first), luminance(second))
  const dark = Math.min(luminance(first), luminance(second))
  return (light + 0.05) / (dark + 0.05)
}

export function readableForeground(background: string): string {
  const onWhite = contrastRatio(background, '#ffffff')
  const onInk = contrastRatio(background, '#0f172a')
  if (Math.max(onWhite, onInk) >= 4.5) return onWhite >= onInk ? '#ffffff' : '#0f172a'
  // Mid-tones where neither white nor the ink colour reaches AA (e.g. #777777).
  return onWhite >= contrastRatio(background, '#000000') ? '#ffffff' : '#000000'
}

export type ThemeName = 'light' | 'dark'

/**
 * Hex mirrors of the surface tokens in styles/index.css that text can sit on.
 * theme-contrast.test.ts fails if these drift from the stylesheet.
 */
export const TEXT_SURFACES: Record<ThemeName, Record<'background' | 'card' | 'popover' | 'muted' | 'secondary' | 'accent', string>> = {
  // Mirrors the workspace surface tokens in src/styles/index.css (--ws-surface, --ws-paper, --ws-surface-2, --ws-sel).
  light: { background: '#ffffff', card: '#ffffff', popover: '#ffffff', muted: '#f7f8fa', secondary: '#f7f8fa', accent: '#eef3fd' },
  dark: { background: '#0f0f12', card: '#18181d', popover: '#18181d', muted: '#141418', secondary: '#141418', accent: '#1c2538' },
}

/** `bg-primary/5` ... `bg-primary/20` tints that text-brand also sits on. */
const TINT_ALPHAS = [0.05, 0.1, 0.15, 0.2]
// A little headroom over WCAG AA so 8-bit rounding of the result can't dip under.
const TARGET_CONTRAST = 4.55

export interface Oklch {
  l: number
  c: number
  h: number
}

function srgbToLinear(channel: number): number {
  const value = channel / 255
  return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4
}

function linearToByte(value: number): number {
  const clamped = clamp(value, 0, 1)
  return (clamped <= 0.0031308 ? 12.92 * clamped : 1.055 * clamped ** (1 / 2.4) - 0.055) * 255
}

export function hexToOklch(hex: string): Oklch {
  const [r, g, b] = (parseHex(hex) || parseHex(FALLBACK_PRIMARY)!).map(srgbToLinear)
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b)
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b)
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b)
  const lightness = 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s
  const a = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s
  const bb = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s
  return { l: lightness, c: Math.hypot(a, bb), h: ((Math.atan2(bb, a) * 180) / Math.PI + 360) % 360 }
}

/** Linear sRGB for an OKLCH colour, unclamped, so callers can test gamut. */
function oklchToLinear({ l, c, h }: Oklch): [number, number, number] {
  const hr = (h * Math.PI) / 180
  const a = c * Math.cos(hr)
  const b = c * Math.sin(hr)
  const l_ = (l + 0.3963377774 * a + 0.2158037573 * b) ** 3
  const m_ = (l - 0.1055613458 * a - 0.0638541728 * b) ** 3
  const s_ = (l - 0.0894841775 * a - 1.291485548 * b) ** 3
  return [
    4.0767416621 * l_ - 3.3077115913 * m_ + 0.2309699292 * s_,
    -1.2684380046 * l_ + 2.6097574011 * m_ - 0.3413193965 * s_,
    -0.0041960863 * l_ - 0.7034186147 * m_ + 1.707614701 * s_,
  ]
}

/** Hex for an OKLCH colour, lowering chroma (never hue) until it fits sRGB. */
function oklchToHexInGamut(color: Oklch): string {
  const inGamut = (c: number) => oklchToLinear({ ...color, c }).every((v) => v >= -0.0005 && v <= 1.0005)
  let low = 0
  let high = color.c
  if (inGamut(high)) low = high
  else for (let i = 0; i < 24; i++) {
    const mid = (low + high) / 2
    if (inGamut(mid)) low = mid
    else high = mid
  }
  const [r, g, b] = oklchToLinear({ ...color, c: low })
  return `#${toHex(linearToByte(r))}${toHex(linearToByte(g))}${toHex(linearToByte(b))}`
}

function blend(foreground: string, background: string, alpha: number): string {
  const fg = parseHex(foreground)!
  const bg = parseHex(background)!
  return `#${fg.map((channel, i) => toHex(channel * alpha + bg[i] * (1 - alpha))).join('')}`
}

/**
 * The tenant primary as a readable TEXT colour for a theme. The raw primary is
 * a brand fill (paired with `readableForeground`), so a dark slate that is fine
 * as a button is unreadable as text on a dark card. Keeps the primary if it is
 * already AA on every surface text-brand sits on (plain surfaces and the
 * primary/5..20 tints); otherwise walks OKLCH lightness away from the surface
 * (up in dark, down in light) at the same hue until it is.
 */
export function readablePrimaryText(primaryInput: string, theme: ThemeName): string {
  const primary = parseHex(primaryInput) ? primaryInput.toLowerCase() : FALLBACK_PRIMARY
  const plain = Object.values(TEXT_SURFACES[theme])
  const surfaces = plain.flatMap((surface) => [surface, ...TINT_ALPHAS.map((alpha) => blend(primary, surface, alpha))])
  const passes = (text: string) => surfaces.every((surface) => contrastRatio(text, surface) >= TARGET_CONTRAST)
  if (passes(primary)) return primary
  const start = hexToOklch(primary)
  const direction = theme === 'dark' ? 1 : -1
  for (let step = 1; step <= 200; step++) {
    const candidate = oklchToHexInGamut({ ...start, l: clamp(start.l + direction * step * 0.005, 0, 1) })
    if (passes(candidate)) return candidate
  }
  return theme === 'dark' ? '#ffffff' : '#000000'
}

export function generateTenantPalette(primaryInput: string): TenantPalette {
  const primary = parseHex(primaryInput) ? primaryInput.toLowerCase() : FALLBACK_PRIMARY
  const [hue, saturation, lightness] = rgbToHsl(parseHex(primary)!)
  // Keep the accent close to the seed hue; large hue jumps create rainbow
  // palettes that are difficult to govern in enterprise interfaces.
  const accent = hslToHex(hue + 8, clamp(saturation * 0.72, 0.18, 0.38), clamp(lightness * 0.92, 0.32, 0.46))
  return {
    primary,
    primaryForeground: readableForeground(primary),
    accent,
    accentForeground: readableForeground(accent),
    background: '#f8fafc',
    foreground: '#0f172a',
    muted: '#f1f5f9',
    mutedForeground: '#475569',
    border: '#dbe3ec',
    card: '#ffffff',
    chart: [primary, accent, '#64748b', '#0f766e', '#b7791f'],
  }
}

export function buildTenantBranding(branding: TenantBranding, primary: string): TenantBranding {
  const palette = generateTenantPalette(primary)
  return { ...branding, primary_color: palette.primary, accent_color: palette.accent }
}
