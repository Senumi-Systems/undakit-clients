import { usePhoneLayout } from '@/lib/phone-view'
import { useUIStore } from '@/lib/ui-store'

/** Which top bar is showing: the phone bar at 760 px and under, the desktop bar above. */
export type TopBarPlacement = 'desktop' | 'phone'


/**
 * Open state of one top-bar popover. Each bar mounts its own trigger, so the store's
 * single top menu opens only in the bar that is showing.
 */
export function useTopMenuOpen(menu: 'workspace' | 'account' | 'notifications', placement: TopBarPlacement): [boolean, (open: boolean) => void] {
  const topMenu = useUIStore((state) => state.topMenu)
  const setTopMenu = useUIStore((state) => state.setTopMenu)
  const phone = usePhoneLayout()
  const open = topMenu === menu && phone === (placement === 'phone')
  return [open, (next) => setTopMenu(next ? menu : null)]
}
