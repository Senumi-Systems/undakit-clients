// @vitest-environment jsdom
import { render } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { PhoneZoom } from './PhoneZoom'

function environment(innerWidth: number, screenWidth: number, coarse: boolean) {
  Object.defineProperty(window, 'innerWidth', { configurable: true, value: innerWidth })
  Object.defineProperty(window.screen, 'width', { configurable: true, value: screenWidth })
  vi.stubGlobal('matchMedia', (query: string) => ({ matches: coarse && query.includes('coarse'), media: query, addEventListener: () => undefined, removeEventListener: () => undefined }))
}

afterEach(() => {
  vi.unstubAllGlobals()
  document.documentElement.style.zoom = ''
})

describe('PhoneZoom', () => {
  it.each([
    { name: 'a "Desktop site" phone zooms the page to its screen', inner: 980, screen: 411, coarse: true, zoomed: true },
    { name: 'a phone in normal mode needs no zoom', inner: 411, screen: 411, coarse: true, zoomed: false },
    { name: 'a desktop needs no zoom', inner: 1440, screen: 1440, coarse: false, zoomed: false },
  ])('$name', ({ inner, screen, coarse, zoomed }) => {
    environment(inner, screen, coarse)
    const { unmount } = render(<PhoneZoom />)
    expect(document.documentElement.style.zoom !== '').toBe(zoomed)
    unmount()
    expect(document.documentElement.style.zoom).toBe('')
  })
})
