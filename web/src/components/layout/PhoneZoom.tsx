import { useEffect } from 'react'
import { usePhoneZoom } from '@/lib/phone-view'

/**
 * "Desktop site" on a phone lays every page out wider than the screen; this zooms the whole document back to the
 * screen width. It sits on the root route so public pages (sign-in, sign-up, invite) get it too, not only the
 * workspace layout. Renders nothing.
 */
export function PhoneZoom() {
  const level = usePhoneZoom()
  useEffect(() => {
    // Zoom the whole document, so portaled sheets and menus scale with the page.
    if (level === 1) return
    document.documentElement.style.zoom = String(level)
    return () => { document.documentElement.style.zoom = '' }
  }, [level])
  return null
}
