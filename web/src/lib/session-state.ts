import { useSyncExternalStore } from 'react'

// Set when a workspace request comes back 401 after sign-in: the page stays on screen
// and a dialog asks the person to sign in again.
let ended = false
const listeners = new Set<() => void>()

export function markSessionEnded(): void {
  if (ended) return
  ended = true
  for (const listener of listeners) listener()
}

export function clearSessionEnded(): void {
  if (!ended) return
  ended = false
  for (const listener of listeners) listener()
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

export function useSessionEnded(): boolean {
  return useSyncExternalStore(subscribe, () => ended, () => false)
}

/** A 401 from a workspace API call ends the session, except sign-in and console calls, which answer 401 for bad credentials. */
export function isSessionEndingPath(path: string): boolean {
  return !path.includes('/auth/') && !path.includes('/console')
}
