import { useEffect, type RefObject } from 'react'
import { currentPhoneEnvironment, isTouchPhone, PHONE_MAX_SCREEN_WIDTH, phoneZoom, type PhoneEnvironment } from '@/lib/phone-view'
import { appRootWidth } from './record-panel-route'

export const PHONE_SHEET_INSET_PX = 8

// Phone as the layout decides it: a touch phone (also in "Desktop site" mode), or an app root at most 760 px wide.
function isPhoneLayout(env: PhoneEnvironment): boolean {
  return isTouchPhone(env) || appRootWidth() <= PHONE_MAX_SCREEN_WIDTH
}

/**
 * Keeps a phone sheet above the on-screen keyboard. When the visual viewport shrinks
 * (keyboard open, pinch zoom) the sheet is resized to the visible area, so its sticky
 * footer stays on screen. In "Desktop site" mode the root is zoomed, so visual viewport
 * sizes are divided by the zoom to get CSS px. Writes styles directly; no React state.
 */
export function useKeyboardFit(ref: RefObject<HTMLElement | null>) {
  useEffect(() => {
    const viewport = window.visualViewport
    const element = ref.current
    if (!viewport || !element) return
    const fit = () => {
      const env = currentPhoneEnvironment()
      if (!isPhoneLayout(env)) {
        element.style.height = ''
        element.style.top = ''
        return
      }
      const zoom = phoneZoom(env)
      element.style.height = `${viewport.height / zoom - PHONE_SHEET_INSET_PX}px`
      element.style.top = `${viewport.offsetTop / zoom + PHONE_SHEET_INSET_PX}px`
    }
    fit()
    viewport.addEventListener('resize', fit)
    viewport.addEventListener('scroll', fit)
    return () => {
      viewport.removeEventListener('resize', fit)
      viewport.removeEventListener('scroll', fit)
      element.style.height = ''
      element.style.top = ''
    }
  }, [ref])
}
