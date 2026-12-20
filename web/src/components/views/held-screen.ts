import { createContext, useContext } from 'react'

/** What the sale header asks of the register: show the held list, and close the phone sale sheet after a hold. */
export interface HeldScreenControls {
  openHeld: () => void
  closeSheet: () => void
}

const NONE: HeldScreenControls = { openHeld: () => {}, closeSheet: () => {} }

export const HeldScreenContext = createContext<HeldScreenControls>(NONE)

export function useHeldScreen(): HeldScreenControls {
  return useContext(HeldScreenContext)
}
