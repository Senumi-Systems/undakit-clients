// @vitest-environment jsdom
import { describe, expect, it } from 'vitest'
import { render } from '@testing-library/react'
import { DesignIcon } from './design-icon'
import { designIconPaths, type DesignIconName } from './design-icons'

describe('DesignIcon', () => {
  it.each<[DesignIconName, string]>([
    ['sort', 'M7 4v12M4 7l3-3 3 3M13 16V4M10 13l3 3 3-3'],
    ['columns', 'M3 4h14v12H3zM8 4v12M13 4v12'],
    ['rowsComfortable', 'M7 5h10M7 10h10M7 15h10M3.5 5h.01M3.5 10h.01M3.5 15h.01'],
    ['rowsCompact', 'M4 5h12M4 9h12M4 13h8'],
    ['plus', 'M10 4v12M4 10h12'],
    ['check', 'M4 10l4 4 8-8'],
    ['search', 'M9 3a6 6 0 1 1 0 12a6 6 0 1 1 0-12M13.5 13.5L17 17'],
    ['close', 'M5 5l10 10M15 5L5 15'],
    ['lock', 'M5 9h10v8H5zM7 9V6a3 3 0 0 1 6 0v3'],
    ['fx', 'M9 4c-2 0-2 2-2 4v6c0 2-1 3-3 3M5 9h5M11 9l5 6M16 9l-5 6'],
    ['trash', 'M4 6h12M8 6V4h4v2M6 6l1 11h6l1-11'],
  ])('%s draws the design path', (name, d) => {
    expect(designIconPaths[name]).toBe(d)
  })

  it.each([
    ['size defaults to 16', undefined, '16'],
    ['size 12', 12, '12'],
  ])('%s', (_name, size, expected) => {
    const { container } = render(<DesignIcon name="plus" size={size} className="text-ws-ink-3" />)
    const svg = container.querySelector('svg')!
    expect(svg.getAttribute('width')).toBe(expected)
    expect(svg.getAttribute('height')).toBe(expected)
    expect(svg.getAttribute('viewBox')).toBe('0 0 20 20')
    expect(svg.getAttribute('aria-hidden')).toBe('true')
    expect(svg.getAttribute('stroke')).toBe('currentColor')
    expect(svg.getAttribute('stroke-width')).toBe('2')
    expect(svg.getAttribute('stroke-linecap')).toBe('round')
    expect(svg.getAttribute('stroke-linejoin')).toBe('round')
    expect(svg.getAttribute('class')).toBe('text-ws-ink-3')
    expect(container.querySelectorAll('path')).toHaveLength(1)
    expect(container.querySelector('path')!.getAttribute('d')).toBe(designIconPaths.plus)
  })
})
