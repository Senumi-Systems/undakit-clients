import { useSyncExternalStore } from 'react'
import { readLocalValue, writeLocalValue } from './browser-storage'

/** Widest screen (CSS px) that counts as a phone. */
export const PHONE_MAX_SCREEN_WIDTH = 760
const PHONE_TABLE_KEY = 'ws-phone-table'

/** What the device reports about itself; the browser fills it in, tests pass their own. */
export interface PhoneEnvironment {
  /** `(pointer: coarse)`: a finger, not a mouse. */
  coarse: boolean
  /** `screen.width` in CSS px. Chrome keeps this at the device width in "Desktop site" mode. */
  screenWidth: number
  /** `window.innerWidth` in CSS px. In "Desktop site" mode Chrome lays the page out at about 980. */
  innerWidth: number
}

/** A touch phone, in normal or "Desktop site" mode. Uses the screen, never the viewport. */
export function isTouchPhone(env: Pick<PhoneEnvironment, 'coarse' | 'screenWidth'>): boolean {
  return env.coarse && env.screenWidth <= PHONE_MAX_SCREEN_WIDTH
}

/**
 * The zoom that lays a "Desktop site" page out at the screen's width: innerWidth / screen.width.
 * 1 everywhere else. At this zoom 13 CSS px text is 13 device px, and a 44 CSS px target is 44 device px.
 */
export function phoneZoom(env: PhoneEnvironment): number {
  if (!isTouchPhone(env) || env.innerWidth <= env.screenWidth) return 1
  return env.innerWidth / env.screenWidth
}

/** Device pixels a CSS length covers on screen at a given zoom. Used to check text and target minimums. */
export function onScreenPx(cssPx: number, zoom: number, env: Pick<PhoneEnvironment, 'innerWidth' | 'screenWidth'>): number {
  return cssPx * zoom * (env.screenWidth / env.innerWidth)
}

/** The device as the browser reports it now. */
export function currentPhoneEnvironment(): PhoneEnvironment {
  return {
    coarse: typeof window.matchMedia === 'function' && window.matchMedia('(pointer: coarse)').matches,
    screenWidth: window.screen?.width ?? window.innerWidth,
    innerWidth: window.innerWidth,
  }
}

function subscribeEnvironment(onChange: () => void): () => void {
  window.addEventListener('resize', onChange)
  window.addEventListener('orientationchange', onChange)
  return () => {
    window.removeEventListener('resize', onChange)
    window.removeEventListener('orientationchange', onChange)
  }
}

// useSyncExternalStore needs primitive snapshots, so each hook reads one number or boolean.
/** The root zoom for a phone in "Desktop site" mode; 1 otherwise. Re-checked on resize and rotation. */
export function usePhoneZoom(): number {
  return useSyncExternalStore(subscribeEnvironment, () => phoneZoom(currentPhoneEnvironment()), () => 1)
}

/**
 * The phone layout: a window no wider than a phone, or a phone in "Desktop site" mode. In that mode the
 * viewport is about 980 px, so width media queries say desktop while the zoomed page is phone-sized.
 */
export function phoneLayout(env: PhoneEnvironment): boolean {
  return env.innerWidth <= PHONE_MAX_SCREEN_WIDTH || phoneZoom(env) !== 1
}

/** The phone layout now. Popover placement, sheets and the top bar use this, not a width media query. */
export function isPhoneLayout(): boolean {
  return typeof window !== 'undefined' && phoneLayout(currentPhoneEnvironment())
}

/** The phone layout, re-checked on resize and rotation. */
export function usePhoneLayout(): boolean {
  return useSyncExternalStore(subscribeEnvironment, isPhoneLayout, () => false)
}

/** True on a touch phone, whichever mode it is in. */
export function useTouchPhone(): boolean {
  return useSyncExternalStore(subscribeEnvironment, () => isTouchPhone(currentPhoneEnvironment()), () => false)
}

/** Whether this device shows the full table on a phone. Remembered per device; storage failures fall back to cards. */
export function readPhoneTablePreference(): boolean {
  return readLocalValue(PHONE_TABLE_KEY) === '1'
}

export function writePhoneTablePreference(fullTable: boolean): void {
  writeLocalValue(PHONE_TABLE_KEY, fullTable ? '1' : '0')
}
