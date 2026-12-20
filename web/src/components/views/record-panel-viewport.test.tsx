// @vitest-environment jsdom
import { act, cleanup, renderHook } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { clearAppRoots, stubAppWidth } from '@/test/app-root-width'
import { useKeyboardFit } from './record-panel-viewport'

type Listener = () => void

function fakeViewport(height: number, offsetTop = 0) {
  const listeners = new Map<string, Set<Listener>>()
  const viewport = {
    height,
    offsetTop,
    addEventListener: (type: string, fn: Listener) => { listeners.set(type, (listeners.get(type) ?? new Set()).add(fn)) },
    removeEventListener: (type: string, fn: Listener) => { listeners.get(type)?.delete(fn) },
    emit(type: string) { listeners.get(type)?.forEach((fn) => fn()) },
  }
  return viewport
}

interface Device {
  /** `(pointer: coarse)` */
  coarse: boolean
  screenWidth: number
  innerWidth: number
}

function setup(device: Device, viewport: ReturnType<typeof fakeViewport> | undefined) {
  vi.stubGlobal('visualViewport', viewport)
  vi.stubGlobal('matchMedia', (query: string) => ({ matches: query === '(pointer: coarse)' ? device.coarse : false }))
  vi.stubGlobal('screen', { width: device.screenWidth })
  vi.stubGlobal('innerWidth', device.innerWidth)
  const element = document.createElement('section')
  const ref = { current: element }
  return { element, ref }
}

afterEach(() => {
  cleanup()
  clearAppRoots()
  vi.unstubAllGlobals()
})

const PHONE: Device = { coarse: true, screenWidth: 390, innerWidth: 390 }
const DESKTOP_SITE_PHONE: Device = { coarse: true, screenWidth: 390, innerWidth: 980 }
const DESKTOP: Device = { coarse: false, screenWidth: 1440, innerWidth: 1024 }

describe('useKeyboardFit', () => {
  it.each([
    { name: 'phone: sheet ends at the visible bottom, 8 px inset from the top', device: PHONE, height: 844, offsetTop: 0, expectHeight: 836, expectTop: 8 },
    { name: 'phone: offset viewport keeps the same inset', device: PHONE, height: 500, offsetTop: 12, expectHeight: 492, expectTop: 20 },
  ])('$name', ({ device, height, offsetTop, expectHeight, expectTop }) => {
    const { element, ref } = setup(device, fakeViewport(height, offsetTop))
    renderHook(() => useKeyboardFit(ref))
    expect(element.style.height).toBe(`${expectHeight}px`)
    expect(element.style.top).toBe(`${expectTop}px`)
  })

  it('desktop-site phone (root zoomed to 980/390): fit uses zoom-corrected CSS px', () => {
    // zoom = 980 / 390; visual viewport 980 device px is 390 CSS px, and offset 98 device px is 39 CSS px.
    const { element, ref } = setup(DESKTOP_SITE_PHONE, fakeViewport(980, 98))
    renderHook(() => useKeyboardFit(ref))
    expect(parseFloat(element.style.height)).toBeCloseTo(382, 6)
    expect(parseFloat(element.style.top)).toBeCloseTo(47, 6)
  })

  it('narrow app root on a desktop browser counts as a phone', () => {
    stubAppWidth(700)
    const { element, ref } = setup(DESKTOP, fakeViewport(600, 0))
    renderHook(() => useKeyboardFit(ref))
    expect(element.style.height).toBe('592px')
    expect(element.style.top).toBe('8px')
  })

  it('desktop: no inline styles', () => {
    stubAppWidth(1200)
    const { element, ref } = setup(DESKTOP, fakeViewport(500, 0))
    renderHook(() => useKeyboardFit(ref))
    expect(element.style.height).toBe('')
    expect(element.style.top).toBe('')
  })

  it('refits on keyboard resize and clears inline styles on unmount', () => {
    const viewport = fakeViewport(800)
    const { element, ref } = setup(PHONE, viewport)
    const { unmount } = renderHook(() => useKeyboardFit(ref))
    viewport.height = 420
    act(() => viewport.emit('resize'))
    expect(element.style.height).toBe('412px')
    unmount()
    expect(element.style.height).toBe('')
  })

  it('does nothing without the visual viewport API', () => {
    const { element, ref } = setup(PHONE, undefined)
    renderHook(() => useKeyboardFit(ref))
    expect(element.style.height).toBe('')
  })
})
