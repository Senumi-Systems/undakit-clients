import { useLayoutEffect, useSyncExternalStore } from 'react'

// Whether the rendered screen is a register. A register draws its own header (Back, Till), so the
// workspace sidebar, top bars and bottom bar step aside. The manifest renderer sets it; the shell reads it.
let registerScreen = false
const listeners = new Set<() => void>()

function setRegisterScreen(next: boolean): void {
  if (next === registerScreen) return
  registerScreen = next
  listeners.forEach((listener) => listener())
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener)
  return () => { listeners.delete(listener) }
}

/** Called by the screen that renders a manifest: true while a register layout is on screen. */
export function useRegisterScreen(isRegister: boolean): void {
  // Layout effect: the chrome is already gone when the register first paints.
  useLayoutEffect(() => {
    setRegisterScreen(isRegister)
    return () => setRegisterScreen(false)
  }, [isRegister])
}

/** The shell's view of the current screen: true while a register is on screen. */
export function useRegisterScreenShown(): boolean {
  return useSyncExternalStore(subscribe, () => registerScreen, () => false)
}
