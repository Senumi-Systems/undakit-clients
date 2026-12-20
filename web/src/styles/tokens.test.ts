import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

// The stylesheet source, read as plain text (vitest does not process CSS).
const css = readFileSync(new URL('./index.css', import.meta.url), 'utf8')

function block(selector: ':root' | '.dark'): string {
  const start = css.indexOf(`\n${selector} {`)
  if (start < 0) throw new Error(`missing ${selector} block`)
  return css.slice(start, css.indexOf('\n}', start))
}

const THEMES = [
  ['light', ':root'],
  ['dark', '.dark'],
] as const

// Franken UI / shadcn variables must point at the Assistant tokens (DS-Tokens "Franken UI theme mapping").
const FRANKEN_MAP: Array<[string, string]> = [
  ['background', 'ws-surface'], ['foreground', 'ws-ink'],
  ['card', 'ws-paper'], ['card-foreground', 'ws-ink'],
  ['popover', 'ws-paper'], ['popover-foreground', 'ws-ink'],
  ['primary', 'ws-action'], ['primary-foreground', 'ws-paper'],
  ['secondary', 'ws-surface-2'], ['secondary-foreground', 'ws-ink'],
  ['muted', 'ws-surface-2'], ['muted-foreground', 'ws-ink-3'],
  ['accent', 'ws-sel'], ['accent-foreground', 'ws-ink'],
  ['destructive', 'ws-red'], ['destructive-foreground', 'ws-paper'],
  ['border', 'ws-line'], ['input', 'ws-line-control'], ['ring', 'ws-accent'],
]

describe.each(THEMES)('Franken UI variables map to Assistant tokens (%s)', (_theme, selector) => {
  it.each(FRANKEN_MAP)('--%s uses var(--%s)', (name, ws) => {
    expect(block(selector)).toContain(`--${name}: var(--${ws});`)
  })

  it('keeps the tenant text override wired to --primary', () => {
    expect(block(selector)).toMatch(/--primary-text:\s*var\(--primary-text-(light|dark),\s*var\(--primary\)\)/)
  })
})

describe.each(THEMES)('new workspace tokens exist (%s)', (_theme, selector) => {
  it.each(['ws-canvas', 'ws-shade-1', 'ws-shade-2', 'ws-shade-3', 'ws-skeleton-hi'])('--%s is declared', (name) => {
    expect(block(selector)).toMatch(new RegExp(`--${name}:\\s*\\S`))
  })
})

describe('shared tokens and motion', () => {
  it.each([
    ['--ws-canvas light', ':root', '--ws-canvas: #F4F5F7'],
    ['--ws-canvas dark', '.dark', '--ws-canvas: #0B0B0D'],
    ['--ws-shade-3 light', ':root', '--ws-shade-3: rgba(15,15,18,0.12)'],
    ['--ws-shade-3 dark', '.dark', '--ws-shade-3: rgba(0,0,0,0.5)'],
    ['--ws-ease-out', ':root', '--ws-ease-out: cubic-bezier(0.23,1,0.32,1)'],
  ] as const)('%s', (_label, selector, expected) => {
    expect(block(selector).replace(/\s+/g, ' ')).toContain(expected.replace(/\s+/g, ' '))
  })

  it('density tokens: roomy 40/12, compact 32/10', () => {
    expect(css).toMatch(/:root \{\s*--ws-row-h: 40px;\s*--ws-cell-px: 12px;/)
    expect(css).toMatch(/\[data-density='compact'\] \{\s*--ws-row-h: 32px;\s*--ws-cell-px: 10px;/)
  })

  it('defines the toast rise and skeleton shimmer keyframes', () => {
    expect(css).toMatch(/@keyframes ws-up \{[^}]*translateY\(8px\)/)
    expect(css).toMatch(/@keyframes ws-shim \{/)
  })

  it('skeletons shimmer instead of pulsing and stop under reduced motion', () => {
    expect(css).toMatch(/\[data-skel\] \{[^}]*animation: ws-shim 1\.2s/)
    expect(css).not.toMatch(/ws-pulse/)
    expect(css).toMatch(/@media \(prefers-reduced-motion: reduce\) \{\s*\[data-skel\] \{ animation: none; \}/)
  })

  it.each([
    ['ws-text-title', '22px', '700'],
    ['ws-text-heading', '18px', '700'],
    ['ws-text-subheading', '15px', '700'],
    ['ws-text-body', '14px', '400'],
    ['ws-text-small', '13px', '400'],
    ['ws-text-caption', '12px', '600'],
  ])('@utility %s is %s / %s', (name, size, weight) => {
    const body = css.slice(css.indexOf(`@utility ${name} {`), css.indexOf('}', css.indexOf(`@utility ${name} {`)))
    expect(body).toContain(`font-size: ${size}`)
    expect(body).toContain(`font-weight: ${weight}`)
  })

  it('phones use 16 px inputs (base layer, so text utilities still win)', () => {
    expect(css).toMatch(/@media \(max-width: 640px\) \{\s*input:not\(\[type='checkbox'\]\)[\s\S]*font-size: 16px;/)
  })
})

describe('focus ring', () => {
  it('buttons and links: a 2 px ink outline offset 2 px, with no halo', () => {
    const at = css.indexOf(':focus-visible {')
    expect(at).toBeGreaterThanOrEqual(0)
    const body = css.slice(at, css.indexOf('}', at))
    expect(body).toContain('outline: 2px solid var(--ws-ink);')
    expect(body).toContain('outline-offset: 2px;')
    expect(body).not.toContain('box-shadow')
  })

  it('fields: the border turns accent with a soft 3 px glow on the same radius, and no outline', () => {
    const at = css.indexOf('border-color: var(--ws-accent);')
    expect(at).toBeGreaterThanOrEqual(0)
    const body = css.slice(at, css.indexOf('}', at))
    expect(body).toContain('box-shadow: 0 0 0 3px color-mix(in srgb, var(--ws-accent) 25%, transparent);')
    expect(css.slice(css.lastIndexOf('{', at) - 80, at)).toContain('outline: none;')
  })
})

describe('radius scale from the design book', () => {
  it.each([
    ['--radius-sm', '4px'],
    ['--radius-md', '6px'],
    ['--radius-lg', '8px'],
    ['--radius-xl', '12px'],
    ['--radius-2xl', '16px'],
  ])('%s is %s', (name, value) => {
    expect(css).toContain(`\n  ${name}: ${value};`)
  })

  it('keeps the base radius and the 12 px card radius', () => {
    expect(css).toContain('--radius: 0.5rem;')
    expect(css).toContain('--ws-radius-card: 12px;')
  })
})
