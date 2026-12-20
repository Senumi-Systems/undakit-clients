// @vitest-environment jsdom
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { Kbd } from './kbd'
import { printedKeyName } from './kbd-keys'

describe('printedKeyName', () => {
  it.each([
    { key: 'Enter', mac: false, out: '↵' },
    { key: 'Escape', mac: false, out: 'Esc' },
    { key: 'Control', mac: false, out: 'Ctrl' },
    { key: 'Control', mac: true, out: '⌘' },
    { key: 'Ctrl', mac: true, out: '⌘' },
    { key: 'Shift', mac: true, out: 'Shift' },
    { key: 'K', mac: false, out: 'K' },
  ])('$key on mac=$mac prints $out', ({ key, mac, out }) => {
    expect(printedKeyName(key, mac)).toBe(out)
  })
})

describe('Kbd', () => {
  it('renders one cap per key, in order', () => {
    const html = renderToStaticMarkup(<Kbd keys={['Ctrl', 'K']} />)
    expect(html.match(/<kbd/g)).toHaveLength(2)
    expect(html.indexOf('Ctrl')).toBeLessThan(html.indexOf('>K<'))
  })

  it('a single string is one cap', () => {
    const html = renderToStaticMarkup(<Kbd keys="Ctrl K" />)
    expect(html.match(/<kbd/g)).toHaveLength(1)
    expect(html).toContain('Ctrl K')
  })

  it.each([
    { name: 'default uses surface-2 fill and line-2 border', inverse: false, has: ['bg-ws-surface-2', 'border-ws-line-2', 'text-ws-ink-3'], hasNot: ['bg-transparent'] },
    { name: 'inverse is transparent with a paper outline', inverse: true, has: ['bg-transparent', 'border-[var(--ws-paper-35)]', 'text-current'], hasNot: ['bg-ws-surface-2'] },
  ])('$name', ({ inverse, has, hasNot }) => {
    const html = renderToStaticMarkup(<Kbd keys="K" inverse={inverse} />)
    for (const token of has) expect(html).toContain(token)
    for (const token of hasNot) expect(html).not.toContain(token)
  })

  it('is hidden on phones and touch, and is not focusable', () => {
    const html = renderToStaticMarkup(<Kbd keys="K" />)
    expect(html).toContain('hidden')
    expect(html).toContain('tablet:inline-flex')
    expect(html).toContain('touch:!hidden')
    expect(html).not.toContain('tabindex')
  })

  it.each([
    { name: 'hidden from screen readers by default', announce: false, hidden: true },
    { name: 'announced when asked', announce: true, hidden: false },
  ])('$name', ({ announce, hidden }) => {
    const html = renderToStaticMarkup(<Kbd keys="Esc" announce={announce} />)
    expect(html.includes('aria-hidden="true"')).toBe(hidden)
  })
})
