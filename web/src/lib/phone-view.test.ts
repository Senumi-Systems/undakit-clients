// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { renderHook, act, cleanup } from '@testing-library/react'
import { isTouchPhone, onScreenPx, phoneLayout, phoneZoom, readPhoneTablePreference, usePhoneZoom, writePhoneTablePreference, type PhoneEnvironment } from './phone-view'

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  window.localStorage.clear()
  window.innerWidth = 1024
})

const NORMAL_PHONE: PhoneEnvironment = { coarse: true, screenWidth: 390, innerWidth: 390 }
const DESKTOP_SITE_PHONE: PhoneEnvironment = { coarse: true, screenWidth: 390, innerWidth: 980 }

describe('touch phone detection', () => {
  it.each([
    ['normal phone', { coarse: true, screenWidth: 390, innerWidth: 390 }, true],
    ['phone in Desktop site mode', DESKTOP_SITE_PHONE, true],
    ['large phone at the 760 px limit', { coarse: true, screenWidth: 760, innerWidth: 980 }, true],
    ['tablet is not a phone', { coarse: true, screenWidth: 900, innerWidth: 900 }, false],
    ['narrow window with a mouse is not a phone', { coarse: false, screenWidth: 390, innerWidth: 390 }, false],
    ['desktop is not a phone', { coarse: false, screenWidth: 1440, innerWidth: 1440 }, false],
  ])('%s', (_name, env, expected) => {
    expect(isTouchPhone(env)).toBe(expected)
  })
})

describe('phone layout', () => {
  it.each([
    ['normal phone', NORMAL_PHONE, true],
    ['phone in Desktop site mode: the viewport says desktop, the screen says phone', DESKTOP_SITE_PHONE, true],
    ['narrow desktop window', { coarse: false, screenWidth: 1440, innerWidth: 700 }, true],
    ['window at the 760 px limit', { coarse: false, screenWidth: 1440, innerWidth: 760 }, true],
    ['desktop', { coarse: false, screenWidth: 1440, innerWidth: 1280 }, false],
    ['touch tablet', { coarse: true, screenWidth: 900, innerWidth: 1200 }, false],
  ])('%s', (_name, env, expected) => {
    expect(phoneLayout(env)).toBe(expected)
  })
})

describe('phone zoom', () => {
  it.each([
    ['normal phone keeps zoom 1', NORMAL_PHONE, 1],
    ['Desktop site lays the page out at the screen width', DESKTOP_SITE_PHONE, 980 / 390],
    ['desktop never zooms', { coarse: false, screenWidth: 1440, innerWidth: 1280 }, 1],
    ['a touch tablet never zooms', { coarse: true, screenWidth: 900, innerWidth: 1200 }, 1],
  ])('%s', (_name, env, expected) => {
    expect(phoneZoom(env)).toBeCloseTo(expected, 10)
  })

  it('13 CSS px text and a 44 CSS px target stay 13 and 44 device px at the Desktop site zoom', () => {
    const zoom = phoneZoom(DESKTOP_SITE_PHONE)
    expect(onScreenPx(13, zoom, DESKTOP_SITE_PHONE)).toBeCloseTo(13, 10)
    expect(onScreenPx(44, zoom, DESKTOP_SITE_PHONE)).toBeCloseTo(44, 10)
  })

  it('re-reads the environment on resize and rotation', () => {
    vi.stubGlobal('screen', { width: 390 })
    vi.stubGlobal('matchMedia', (query: string) => ({ matches: query === '(pointer: coarse)', addEventListener() {}, removeEventListener() {} }))
    window.innerWidth = 980
    const { result } = renderHook(() => usePhoneZoom())
    expect(result.current).toBeCloseTo(980 / 390, 10)
    act(() => { window.innerWidth = 390; window.dispatchEvent(new Event('orientationchange')) })
    expect(result.current).toBe(1)
  })
})

describe('phone table preference', () => {
  it('defaults to cards and remembers the choice on this device', () => {
    expect(readPhoneTablePreference()).toBe(false)
    writePhoneTablePreference(true)
    expect(readPhoneTablePreference()).toBe(true)
    writePhoneTablePreference(false)
    expect(readPhoneTablePreference()).toBe(false)
  })

  it('falls back to cards when storage is denied', () => {
    vi.stubGlobal('window', { get localStorage() { throw new Error('denied') } })
    expect(readPhoneTablePreference()).toBe(false)
  })
})
