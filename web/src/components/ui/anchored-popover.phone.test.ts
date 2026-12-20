// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { positionPopover } from './anchored-popover'

function phone(matches: boolean) {
  vi.stubGlobal('matchMedia', (query: string) => ({ matches, media: query, addEventListener: () => undefined, removeEventListener: () => undefined }))
}

function anchorAt(top: number): HTMLElement {
  const anchor = document.createElement('div')
  anchor.getBoundingClientRect = () => ({ top, bottom: top + 40, left: 16, right: 374, width: 358, height: 40, x: 16, y: top, toJSON: () => ({}) })
  return anchor
}

describe('positionPopover on a phone', () => {
  afterEach(() => { vi.unstubAllGlobals() })

  it('anchors a popover with no phone layout to its field (a combobox list stays on screen)', () => {
    phone(true)
    const popover = document.createElement('div')
    positionPopover(popover, anchorAt(300), { matchAnchor: true })
    expect(popover.style.top).toBe('344px')
    expect(popover.style.left).toBe('16px')
  })

  it('leaves a popover that draws its own bottom sheet to CSS', () => {
    phone(true)
    const popover = document.createElement('div')
    popover.style.top = '10px'
    positionPopover(popover, anchorAt(300), { phoneSheet: true })
    expect(popover.getAttribute('style')).toBeNull()
  })
})
