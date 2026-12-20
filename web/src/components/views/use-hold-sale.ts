import { TILL_CONFIRM_TOAST_MS, toast } from '@/components/ui/toast'
import { HELD_LIMIT } from '@/lib/cart-store'
import { useTillHeld } from '@/lib/till-held'
import { useTillSession } from '@/lib/till-session'
import { useHeldScreen } from './held-screen'

/** Puts the focus back on the search box, unless a full-screen sheet is open over it. */
function focusScanField() {
  if (document.querySelector('[data-register-region="side"][aria-modal="true"]')) return
  document.querySelector<HTMLInputElement>('[data-scan-field]')?.focus({ preventScroll: true })
}

/** Holds the active sale with its toast and focus. The sale header's Hold and the till menu's Hold share it. */
export function useHoldSale(): () => void {
  const { entries, current, hold } = useTillHeld(useTillSession())
  const screen = useHeldScreen()
  return () => {
    const sale = current
    const result = hold()
    if (result === 'full') toast.show({ message: `${HELD_LIMIT} held sales is the most for one till. Recall or delete one first.`, durationMs: TILL_CONFIRM_TOAST_MS })
    if (result === 'no-number') toast.show({ message: 'No sale numbers left on this till. Go online to reserve more.', durationMs: TILL_CONFIRM_TOAST_MS })
    if (result !== 'held') return
    toast.show({ message: `Sale ${sale ? `${sale} ` : ''}held. Find it under Held (${entries.length + 1}).`, durationMs: TILL_CONFIRM_TOAST_MS })
    screen.closeSheet()
    focusScanField()
  }
}
