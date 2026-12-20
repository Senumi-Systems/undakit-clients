import { useSyncExternalStore } from 'react'

// Connection state for the whole app: offline when the browser says so or two requests
// failed in 10 seconds; "back" for 3 seconds after an offline spell ends. Kept outside React
// so the API client can report failures without rendering anything.
export type ConnectionStatus = 'online' | 'offline' | 'back'

const FAILURE_WINDOW_MS = 10_000
const FAILURE_LIMIT = 2
const BACK_MS = 3_000

let browserOffline = typeof navigator !== 'undefined' && navigator.onLine === false
let failures: number[] = []
let status: ConnectionStatus = browserOffline ? 'offline' : 'online'
let backTimer: ReturnType<typeof setTimeout> | undefined
const listeners = new Set<() => void>()

function emit() {
  for (const listener of listeners) listener()
}

function recentFailures(now: number): number {
  return failures.filter((at) => now - at < FAILURE_WINDOW_MS).length
}

function refresh() {
  const offline = browserOffline || recentFailures(Date.now()) >= FAILURE_LIMIT
  let next: ConnectionStatus
  if (offline) {
    clearTimeout(backTimer)
    next = 'offline'
  } else if (status === 'offline') {
    clearTimeout(backTimer)
    backTimer = setTimeout(() => {
      status = 'online'
      emit()
    }, BACK_MS)
    next = 'back'
  } else {
    next = status
  }
  if (next !== status) {
    status = next
    emit()
  }
}

/** A request failed before any response arrived (network error, not an HTTP error). */
export function recordRequestFailure(): void {
  const now = Date.now()
  failures = [...failures.filter((at) => now - at < FAILURE_WINDOW_MS), now]
  // Failures age out of the window without another event, so re-check when the oldest one expires.
  setTimeout(refresh, FAILURE_WINDOW_MS)
  refresh()
}

/** A response arrived, so the server is reachable again. */
export function recordRequestSuccess(): void {
  failures = []
  refresh()
}

export function getConnectionStatus(): ConnectionStatus {
  return status
}

export function subscribeConnection(listener: () => void): () => void {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

/** Current connection status; re-renders when it changes. */
export function useConnectionStatus(): ConnectionStatus {
  return useSyncExternalStore(subscribeConnection, getConnectionStatus, () => 'online')
}

/** Test seam: restore the module to its starting state. */
export function resetConnectionForTests(online = true): void {
  clearTimeout(backTimer)
  browserOffline = !online
  failures = []
  status = online ? 'online' : 'offline'
  emit()
}

/** Called from the browser online/offline events; exported so tests can drive it. */
export function setBrowserOnline(online: boolean): void {
  browserOffline = !online
  refresh()
}

if (typeof window !== 'undefined') {
  window.addEventListener('online', () => setBrowserOnline(true))
  window.addEventListener('offline', () => setBrowserOnline(false))
}
