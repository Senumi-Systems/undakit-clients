/// <reference types="node" />
import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { contrastRatio, hexToOklch, readableForeground, readablePrimaryText, TEXT_SURFACES } from '@/lib/tenant-palette'

// The stylesheet source, read as plain text (vitest does not process CSS).
const css = readFileSync(new URL('./index.css', import.meta.url), 'utf8')

function block(selector: ':root' | '.dark'): string {
  const start = css.indexOf(`\n${selector} {`)
  if (start < 0) throw new Error(`missing ${selector} block`)
  return css.slice(start, css.indexOf('\n}', start))
}

function token(theme: 'light' | 'dark', name: string): string {
  // Franken variables alias the workspace tokens (var(--ws-*)); resolve them to hex.
  const alias = block(theme === 'light' ? ':root' : '.dark').match(new RegExp(`--${name}:\\s*var\\(--ws-([a-z0-9-]+)\\)`))
  if (alias) return workspaceToken(theme, alias[1])
  const match = block(theme === 'light' ? ':root' : '.dark').match(new RegExp(`--${name}:\\s*oklch\\(([^)]+)\\)`))
  if (!match) throw new Error(`missing --${name} in ${theme}`)
  const [l, c, h] = match[1].split('/')[0].trim().split(/\s+/).map(Number)
  return oklchToHex(l, c, h)
}

function oklchToHex(l: number, c: number, hDeg: number): string {
  const h = (hDeg * Math.PI) / 180
  const a = c * Math.cos(h)
  const b = c * Math.sin(h)
  const l_ = (l + 0.3963377774 * a + 0.2158037573 * b) ** 3
  const m_ = (l - 0.1055613458 * a - 0.0638541728 * b) ** 3
  const s_ = (l - 0.0894841775 * a - 1.291485548 * b) ** 3
  const lin = [
    4.0767416621 * l_ - 3.3077115913 * m_ + 0.2309699292 * s_,
    -1.2684380046 * l_ + 2.6097574011 * m_ - 0.3413193965 * s_,
    -0.0041960863 * l_ - 0.7034186147 * m_ + 1.707614701 * s_,
  ]
  const hex = lin.map((v) => {
    const clamped = Math.min(1, Math.max(0, v))
    const enc = clamped <= 0.0031308 ? 12.92 * clamped : 1.055 * clamped ** (1 / 2.4) - 0.055
    return Math.round(enc * 255).toString(16).padStart(2, '0')
  })
  return `#${hex.join('')}`
}

/** Composite `fg` at `alpha` over `bg`, as `bg-primary/10` does. */
function tint(fg: string, bg: string, alpha: number): string {
  const channel = (hex: string, i: number) => parseInt(hex.slice(1 + i * 2, 3 + i * 2), 16)
  return `#${[0, 1, 2].map((i) => Math.round(channel(fg, i) * alpha + channel(bg, i) * (1 - alpha)).toString(16).padStart(2, '0')).join('')}`
}

// Tenant branding overrides --primary at runtime, so the tinted surfaces are
// checked against the platform defaults and a slate/blue brand like pos-uat's.
const TENANT_PRIMARIES = ['#334155', '#374155', '#0f766e', '#f97316']

describe('theme tokens meet WCAG AA text contrast (4.5:1)', () => {
  const surfaces: Array<[string, string]> = [
    ['background', 'background'],
    ['card', 'card'],
    ['muted', 'muted'],
    ['accent', 'accent'],
    ['secondary', 'secondary'],
  ]

  describe.each(['light', 'dark'] as const)('%s', (theme) => {
    it.each(surfaces)('muted-foreground on %s', (_label, surface) => {
      expect(contrastRatio(token(theme, surface), token(theme, 'muted-foreground'))).toBeGreaterThanOrEqual(4.5)
    })

    it.each(TENANT_PRIMARIES)('muted-foreground on a primary/10 tint of %s (active cart line)', (primary) => {
      const surface = tint(primary, token(theme, 'card'), 0.1)
      expect(contrastRatio(surface, token(theme, 'muted-foreground'))).toBeGreaterThanOrEqual(4.5)
    })

    it.each([
      ['foreground', 'background'],
      ['card-foreground', 'card'],
      ['primary-foreground', 'primary'],
      ['accent-foreground', 'accent'],
    ])('%s on %s', (fg, bg) => {
      expect(contrastRatio(token(theme, bg), token(theme, fg))).toBeGreaterThanOrEqual(4.5)
    })
  })
})

// Workspace tokens are declared as hex, not oklch.
function workspaceToken(theme: 'light' | 'dark', name: string): string {
  const match = block(theme === 'light' ? ':root' : '.dark').match(new RegExp(`--ws-${name}:\\s*(#[0-9a-fA-F]{6})\\b`))
  if (!match) throw new Error(`missing --ws-${name} in ${theme}`)
  return match[1].toLowerCase()
}

describe('workspace design tokens meet WCAG AA text contrast (4.5:1)', () => {
  const pairs: Array<[text: string, surface: string]> = [
    ['ink-3', 'paper'],
    ['success-ink', 'paper'],
    ['amber-ink', 'paper'],
    ['red-ink', 'paper'],
    ['ink-3', 'surface-2'],
  ]

  describe.each(['light', 'dark'] as const)('%s', (theme) => {
    it.each(pairs)('--ws-%s on --ws-%s', (text, surface) => {
      expect(contrastRatio(workspaceToken(theme, surface), workspaceToken(theme, text))).toBeGreaterThanOrEqual(4.5)
    })
  })
})

// Tenant primaries a real brand could pick: dark navy, slate, saturated
// red/green/amber, near-white and near-black, plus mid-tones that sit at the
// white/dark foreground crossover.
const BRAND_PRIMARIES: Array<[string, string]> = [
  ['dark navy', '#0b1f4d'],
  ['slate (pos-uat)', '#334155'],
  ['saturated red', '#dc2626'],
  ['saturated green', '#16a34a'],
  ['saturated amber', '#f59e0b'],
  ['near-white', '#f8fafc'],
  ['near-black', '#0a0a0a'],
  ['mid grey', '#777777'],
  ['royal blue', '#2563eb'],
  ['purple', '#7c3aed'],
]

describe('tenant primary used as text (text-brand) keeps AA contrast on every surface', () => {
  describe.each(['light', 'dark'] as const)('%s', (theme) => {
    const surfaceTokens = ['background', 'card', 'popover', 'muted', 'secondary', 'accent'] as const

    it('the palette surfaces mirror the stylesheet tokens', () => {
      for (const name of surfaceTokens) expect(TEXT_SURFACES[theme][name]).toBe(token(theme, name))
    })

    describe.each(BRAND_PRIMARIES)('%s', (_label, primary) => {
      const text = readablePrimaryText(primary, theme)

      it.each(surfaceTokens)('on %s', (surface) => {
        expect(contrastRatio(text, token(theme, surface))).toBeGreaterThanOrEqual(4.5)
      })

      it.each([0.05, 0.1, 0.15, 0.2])('on a primary/%s tint over card and background', (alpha) => {
        for (const base of ['card', 'background']) {
          expect(contrastRatio(text, tint(primary, token(theme, base), alpha))).toBeGreaterThanOrEqual(4.5)
        }
      })

      it('keeps the brand hue, and only changes a primary that really was unreadable', () => {
        const before = hexToOklch(primary)
        const after = hexToOklch(text)
        if (before.c > 0.04) {
          const delta = Math.abs(((after.h - before.h + 540) % 360) - 180)
          expect(delta).toBeLessThanOrEqual(6)
        }
        if (text === primary.toLowerCase()) return
        const surfaces = surfaceTokens.flatMap((name) => [0, 0.05, 0.1, 0.15, 0.2].map((alpha) => tint(primary, token(theme, name), alpha)))
        expect(Math.min(...surfaces.map((surface) => contrastRatio(primary, surface)))).toBeLessThan(4.55)
      })
    })
  })

  it.each(BRAND_PRIMARIES)('fills: the computed on-primary foreground is AA on %s', (_label, primary) => {
    expect(contrastRatio(primary, readableForeground(primary))).toBeGreaterThanOrEqual(4.5)
  })

  it('text-brand resolves through --primary-text, not the raw tenant fill', () => {
    expect(css).toMatch(/--color-brand:\s*var\(--primary-text\)/)
    expect(css).toMatch(/--primary-text:\s*var\(--primary-text-light/)
    expect(css).toMatch(/--primary-text:\s*var\(--primary-text-dark/)
  })

  it('no source uses the raw text-primary utility (use text-brand; text-primary-foreground is fine)', () => {
    const offenders = sourceFiles(fileURLToPath(new URL('..', import.meta.url))).filter((file) =>
      /(?<![\w-])text-primary(?![\w-])/.test(readFileSync(file, 'utf8')))
    expect(offenders).toEqual([])
  })
})

function sourceFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name)
    if (entry.isDirectory()) return sourceFiles(path)
    return /\.(tsx?|css)$/.test(entry.name) && !entry.name.includes('.test.') ? [path] : []
  })
}
