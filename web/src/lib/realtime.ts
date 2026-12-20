import { createContext, createElement, useContext, useEffect, useState, type ReactNode } from 'react'
import type { QueryClient } from '@tanstack/react-query'
import { sitePath } from '@/lib/basepath'
import type { RealtimeConnectionState } from '@/types/api'

const RealtimeConnectionContext = createContext<RealtimeConnectionState>({
  state: 'offline',
  detail: 'Realtime is unavailable',
})

export function RealtimeConnectionProvider({ value, children }: { value: RealtimeConnectionState; children: ReactNode }) {
  return createElement(RealtimeConnectionContext.Provider, { value }, children)
}

export interface RealtimeEvent {
  id?: string
  type: string
  transport?: 'websocket' | 'sse'
  site?: string
  doctype?: string
  doc_name?: string
  operation_id?: string
  operation?: string
  correlation_id?: string
  resource?: string
  payload?: Record<string, unknown>
  occurred_at?: string
  title?: string
  message?: string
  severity?: 'info' | 'success' | 'warning' | 'error'
  action?: { label: string; href?: string }
  read?: boolean
  cursor?: string
  replayed?: number
  truncated?: boolean
}

export function describeRealtimeState(state: RealtimeConnectionState): { label: string; tone: 'default' | 'outline' | 'secondary' | 'destructive'; detail: string } {
  switch (state.state) {
    case 'connected':
      return {
        label: 'Live',
        tone: 'default',
        detail: state.detail || 'Live updates are connected',
      }
    case 'reconnecting':
      return {
        label: 'Reconnecting',
        tone: 'outline',
        detail: state.detail || 'Live updates are reconnecting',
      }
    case 'unauthorized':
      return {
        label: 'Unavailable',
        tone: 'destructive',
        detail: state.detail || 'Live updates require authentication',
      }
    case 'offline':
      return {
        label: 'Offline',
        tone: 'secondary',
        detail: state.detail || 'Live updates are offline',
      }
    case 'closed':
      return {
        label: 'Closed',
        tone: 'secondary',
        detail: state.detail || 'Live updates are closed',
      }
    case 'degraded':
      return {
        label: 'Degraded',
        tone: 'outline',
        detail: state.detail || 'Live updates are degraded',
      }
    case 'connecting':
    default:
      return {
        label: 'Connecting',
        tone: 'outline',
        detail: state.detail || 'Live updates are connecting',
      }
  }
}

export function useRealtimeConnection(): RealtimeConnectionState {
  return useContext(RealtimeConnectionContext)
}

export const REALTIME_DOWN_NOTICE_MS = 5000

/** Down means the stream is neither connected nor still connecting. */
export function isRealtimeDown(state: RealtimeConnectionState): boolean {
  return state.state !== 'connected' && state.state !== 'connecting'
}

/** True only after the connection has been down for `graceMs` in a row; a brief blip shows nothing. */
export function useRealtimeDownNotice(state: RealtimeConnectionState, graceMs: number = REALTIME_DOWN_NOTICE_MS): boolean {
  const down = isRealtimeDown(state)
  const [elapsed, setElapsed] = useState(false)
  const [wasDown, setWasDown] = useState(down)
  // Adjust state while rendering when the connection flips, so each outage starts its own grace period.
  if (down !== wasDown) {
    setWasDown(down)
    setElapsed(false)
  }
  useEffect(() => {
    if (!down) return
    const timer = window.setTimeout(() => setElapsed(true), graceMs)
    return () => window.clearTimeout(timer)
  }, [down, graceMs])
  return down && elapsed
}

/** Refetch every workspace projection (after a reconnect or replay). A route already known to have no
 * configured screen stays settled: it only changes when a page event invalidates it explicitly. */
export function invalidateWorkspaceProjections(queryClient: QueryClient): Promise<void> {
  return queryClient.invalidateQueries({ predicate: (query) => !(query.queryKey[0] === 'configured-screen' && query.state.data === null) })
}

export function extractInvalidationKey(event: RealtimeEvent): string | null {
  if (event.resource) return event.resource
  if (event.doctype) return `doctype:${event.doctype}`
  if (event.operation_id) return `operation:${event.operation_id}`
  return null
}

export function mapRealtimeInvalidation(event: RealtimeEvent): Array<{ queryKey: unknown[] }> {
  if (event.type.startsWith('undakit.request.')) return [{ queryKey: ['requests'] }]
  // Request inbox notifications are already recipient-authorized by Engine.
  // Their local realtime projection uses the generic change envelope, so only
  // invalidate the request query; never project the opaque notification payload.
  if (event.type === 'change' && event.operation === 'notification' && typeof event.payload?.request_id === 'string') {
    return [{ queryKey: ['requests'] }]
  }
  const key = extractInvalidationKey(event)
  if (!key) return []
  if (key.startsWith('doctype:')) {
    const doctype = key.slice('doctype:'.length)
    return [
      { queryKey: ['view-data', doctype, true] },
      { queryKey: ['view-data', doctype, false] },
      { queryKey: ['resource', doctype] },
      { queryKey: ['manifest-resource'] },
      { queryKey: ['analytics', 'insights', doctype] },
      { queryKey: ['analytics', 'report'] },
      { queryKey: ['navigation'] },
      { queryKey: ['page-manifest', `/workspace/${doctype}`, undefined] },
      { queryKey: ['page-manifests'] },
    ]
  }
  if (key.startsWith('page:')) {
    const page = key.slice('page:'.length)
    return [{ queryKey: ['page-manifest', page, undefined] }, { queryKey: ['configured-screen'] }]
  }
  if (key.startsWith('operation:')) {
    return [{ queryKey: ['operation', key.slice('operation:'.length)] }]
  }
  return [{ queryKey: [key] }]
}

export function attachRealtimeInvalidation(
  runtimeBaseUrl: string | undefined,
  queryClient: QueryClient,
  onState?: (state: RealtimeConnectionState) => void,
  scopes: string[] = [],
) {
  if (!runtimeBaseUrl) {
    onState?.({ state: 'offline', detail: 'No realtime endpoint configured' })
    return () => undefined
  }

  let aborted = false
  let reconnectDelay = 1000
  let socket: WebSocket | null = null
  let source: EventSource | null = null
  let retryTimer: number | null = null
  let lastEventId = ''
  let authorizationEnded = false
  const sseEventTypes = ['change', 'notification', 'connected', 'heartbeat', 'replay_complete', 'authorization_ended', 'undakit.request.responded']
  let sourceListeners: Array<[string, EventListener]> = []
  const seenEventIds = new Set<string>()

  const endpoint = (base: string) => {
    const params = new URLSearchParams()
    if (scopes.length > 0) params.set('scope', scopes.join(','))
    if (lastEventId) params.set('after', lastEventId)
    const query = params.toString()
    if (!query) return base
    return `${base}${base.includes('?') ? '&' : '?'}${query}`
  }

  const connect = () => {
    if (aborted || authorizationEnded) return
    onState?.({ state: 'connecting' })
    try {
      const wsUrl = new URL(runtimeBaseUrl, window.location?.href || 'http://localhost/')
      wsUrl.protocol = wsUrl.protocol === 'https:' ? 'wss:' : 'ws:'
      socket = new WebSocket(endpoint(wsUrl.toString()))
      socket.onopen = () => {
        reconnectDelay = 1000
        onState?.({ state: 'connected', last_seen_at: new Date().toISOString(), detail: 'WebSocket connected' })
      }
      socket.onmessage = (event) => handleMessage(event.data)
      socket.onerror = () => startSSEFallback()
      socket.onclose = (event) => {
        // The server uses policy violation for an authenticated stream denial.
        // Other close codes (including proxy/upgrade failures) are transient.
        if (event.code === 1008) {
          onState?.({ state: 'unauthorized', detail: 'Sign in again to receive live updates' })
          return
        }
        scheduleReconnect()
      }
      return
    } catch {
      startSSEFallback()
    }
  }

  const closeSocket = () => {
    const current = socket
    socket = null
    if (!current) return
    // Detach before closing: a deliberate WebSocket-to-SSE fallback must not
    // be mistaken for a transport failure and tear down the SSE connection.
    current.onopen = null
    current.onmessage = null
    current.onerror = null
    current.onclose = null
    current.close()
  }

  const closeSource = () => {
    const current = source
    source = null
    if (!current) return
    current.onopen = null
    current.onmessage = null
    current.onerror = null
    for (const [type, listener] of sourceListeners) current.removeEventListener(type, listener)
    sourceListeners = []
    current.close()
  }

  const closeTransport = () => {
    closeSocket()
    closeSource()
  }

  const scheduleReconnect = () => {
    if (aborted || retryTimer !== null) return
    onState?.({
      state: navigator.onLine ? 'reconnecting' : 'offline',
      detail: navigator.onLine ? 'Realtime reconnecting' : 'Browser offline',
    })
    closeTransport()
    const delay = reconnectDelay
    retryTimer = window.setTimeout(() => {
      retryTimer = null
      connect()
    }, delay)
    reconnectDelay = Math.min(reconnectDelay * 2, 30_000)
  }

  const handleMessage = (raw: unknown) => {
    onState?.({ state: 'connected', last_seen_at: new Date().toISOString() })
    const payload = typeof raw === 'string' ? raw : ''
    if (!payload) return
    try {
      const parsed = JSON.parse(payload) as RealtimeEvent
      if (parsed.type === 'authorization_ended') {
        authorizationEnded = true
        closeTransport()
        onState?.({ state: 'unauthorized', detail: 'Your session expired. Sign in again to receive live updates' })
        return
      }
      if (parsed.id) {
        if (seenEventIds.has(parsed.id)) return
        seenEventIds.add(parsed.id)
        lastEventId = parsed.id
        // Keep reconnect deduplication bounded for long-lived workspaces.
        if (seenEventIds.size > 2000) {
          const oldest = seenEventIds.values().next().value
          if (oldest) seenEventIds.delete(oldest)
        }
      }
      if (parsed.type === 'replay_complete') {
        if (parsed.cursor) lastEventId = parsed.cursor
        // Replay establishes the boundary; refetch current projections so
        // missed events and projection lag cannot leave stale UI state.
        void invalidateWorkspaceProjections(queryClient)
        return
      }
      for (const invalidation of mapRealtimeInvalidation(parsed)) {
        void queryClient.invalidateQueries({ queryKey: invalidation.queryKey })
      }
      if (parsed.type === 'change' && parsed.operation === 'notification') {
        if (typeof parsed.payload?.request_id === 'string') return
        const title = typeof parsed.payload?.title === 'string' ? parsed.payload.title : `${parsed.doctype || 'Workspace'} update`
        const message = typeof parsed.payload?.message === 'string' ? parsed.payload.message : `${parsed.doctype || 'A record'} changed state`
        window.dispatchEvent(new CustomEvent('undakit:realtime-notification', { detail: {
          id: parsed.id,
          type: 'notification',
          title,
          message,
          severity: 'info',
          occurred_at: parsed.occurred_at,
          site: parsed.site,
          doctype: parsed.doctype,
          doc_name: parsed.doc_name,
          action: parsed.doctype ? { label: 'Open record type', href: sitePath(`/workspace/${encodeURIComponent(parsed.doctype)}`) } : undefined,
        } satisfies RealtimeEvent }))
        return
      }
      if (parsed.type === 'change') {
        const subject = parsed.doctype || 'Record'
        const isConfigActivation = parsed.operation === 'config_activation'
        const notification: RealtimeEvent = {
          id: parsed.id,
          type: 'notification',
          title: isConfigActivation ? `${subject} is now available` : `${subject} updated`,
          message: isConfigActivation
            ? `${subject} was added or updated in your workspace. Open it to see what is ready.`
            : parsed.doc_name ? `${subject} ${parsed.doc_name} changed` : `${subject} changed`,
          severity: isConfigActivation ? 'success' : 'info',
          occurred_at: parsed.occurred_at,
          site: parsed.site,
          doctype: parsed.doctype,
          doc_name: parsed.doc_name,
          resource: parsed.resource,
          operation: parsed.operation,
          payload: parsed.payload,
          action: parsed.doctype ? { label: isConfigActivation ? 'Open records' : 'Open record type', href: sitePath(`/workspace/${encodeURIComponent(parsed.doctype)}`) } : undefined,
        }
        window.dispatchEvent(new CustomEvent('undakit:realtime-notification', { detail: notification }))
      }
      if (parsed.type === 'notification') {
        window.dispatchEvent(new CustomEvent('undakit:realtime-notification', { detail: parsed }))
      }
    } catch {
      // Ignore malformed realtime payloads.
    }
  }

  const startSSEFallback = () => {
    closeSocket()
    closeSource()
    try {
      source = new EventSource(endpoint(runtimeBaseUrl))
    } catch (error) {
      onState?.({ state: 'offline', detail: error instanceof Error ? error.message : 'Unable to open realtime stream' })
      return
    }

    source.onopen = () => {
      reconnectDelay = 1000
      onState?.({ state: 'connected', last_seen_at: new Date().toISOString(), detail: 'Server-sent events connected' })
    }

    source.onmessage = (event) => handleMessage(event.data)
    // The Engine names SSE events by their payload type (for example `change`
    // and `replay_complete`). EventSource.onmessage only receives unnamed
    // `message` events, so subscribe to the protocol's named event types too.
    sourceListeners = sseEventTypes.map((type) => {
      const listener: EventListener = (event) => handleMessage((event as MessageEvent).data)
      source?.addEventListener(type, listener)
      return [type, listener]
    })

    source.onerror = () => {
      if (aborted) return
      if (source?.readyState !== undefined && source.readyState === EventSource.CLOSED) {
        closeSource()
        // EventSource deliberately hides response status. CLOSED can mean a
        // proxy or server stream failure as well as an auth rejection, so do
        // not tell the user to sign in based on that signal alone.
        if (retryTimer === null) scheduleReconnect()
        return
      }
      if (retryTimer !== null) return
      scheduleReconnect()
    }
  }

  connect()

  const onOnline = () => onState?.({ state: 'reconnecting', detail: 'Network restored' })
  const onOffline = () => onState?.({ state: 'offline', detail: 'Browser offline' })
  window.addEventListener('online', onOnline)
  window.addEventListener('offline', onOffline)

  return () => {
    aborted = true
    if (retryTimer) window.clearTimeout(retryTimer)
    closeTransport()
    window.removeEventListener('online', onOnline)
    window.removeEventListener('offline', onOffline)
  }
}
