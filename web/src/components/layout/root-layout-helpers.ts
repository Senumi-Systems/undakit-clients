import type { RealtimeConnectionState } from '@/types/api'
import type { RealtimeEvent } from '@/lib/realtime'
import { sitePath } from '@/lib/basepath'

export function getRootRealtimeBadge(state: RealtimeConnectionState): { label: string; variant: 'default' | 'outline' | 'secondary' | 'destructive'; detail: string } {
  switch (state.state) {
    case 'connected':
      return { label: 'Realtime connected', variant: 'default', detail: state.detail || 'Live data is connected' }
    case 'reconnecting':
      return { label: 'Realtime reconnecting', variant: 'outline', detail: state.detail || 'Live data is reconnecting' }
    case 'offline':
      return { label: 'Realtime offline', variant: 'secondary', detail: state.detail || 'Live data is offline' }
    case 'unauthorized':
      return { label: 'Realtime unavailable', variant: 'destructive', detail: state.detail || 'Live data requires authentication' }
    case 'closed':
      return { label: 'Realtime closed', variant: 'secondary', detail: state.detail || 'Live data is closed' }
    case 'degraded':
      return { label: 'Realtime degraded', variant: 'outline', detail: state.detail || 'Live data is degraded' }
    case 'connecting':
    default:
      return { label: 'Realtime connecting', variant: 'outline', detail: state.detail || 'Live data is connecting' }
  }
}

export function formatRealtimeNotificationTitle(detail: { title?: string; doc_name?: string; type: string }): string {
  return detail.title || detail.doc_name || detail.type
}

export function formatRealtimeNotificationMessage(detail: { message?: string; doctype?: string }): string {
  return detail.message || detail.doctype || 'Update received'
}

function configActivationKey(detail: RealtimeEvent): string | null {
  if (detail.payload?.source !== 'config_activation' || !detail.doc_name) return null
  return `${detail.site || ''}:${detail.doc_name}`
}

function recordTypes(detail: RealtimeEvent): string[] {
  const current = detail.payload?.record_types
  return Array.isArray(current) ? current.filter((value): value is string => typeof value === 'string') : detail.doctype ? [detail.doctype] : []
}

export function mergeRealtimeNotification(current: RealtimeEvent[], detail: RealtimeEvent): { items: RealtimeEvent[]; isNew: boolean } {
  const key = configActivationKey(detail)
  if (!key) return { items: [detail, ...current].slice(0, 30), isNew: true }

  const index = current.findIndex((item) => configActivationKey(item) === key)
  if (index < 0) return { items: [detail, ...current].slice(0, 30), isNew: true }

  const existing = current[index]
  const names = [...new Set([...recordTypes(existing), ...recordTypes(detail)])]
  const merged: RealtimeEvent = {
    ...existing,
    ...detail,
    id: existing.id || detail.id,
    title: names.length > 1 ? 'New workspace records available' : `${names[0] || detail.doctype || 'Workspace record'} is now available`,
    message: names.length > 1
      ? `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]} are ready in your workspace. Open them to see what is ready.`
      : `${names[0] || detail.doctype || 'A new record type'} was added to your workspace. Open it to see what is ready.`,
    payload: { ...(existing.payload || {}), ...(detail.payload || {}), source: 'config_activation', record_types: names },
    action: names.length > 1
      ? { label: 'Review workspace changes', href: sitePath('/workspace') }
      : detail.action || existing.action,
    read: existing.read,
  }
  const next = [...current]
  next[index] = merged
  return { items: next, isNew: false }
}

/**
 * Shell visibility classes, driven by the width of the root `@container/app` (the viewport in normal use).
 * 1024px is where the sidebar sits beside content; below it the sidebar lives behind the menu sheet.
 * 761px is where the desktop top bar takes over from the phone top and bottom bars. Register screens hide the whole workspace chrome at every width: the register has its own header with Back.
 */
export function shellVisibilityClasses(compactChrome: boolean): { sidebar: string; sheet: string; menuButton: string; desktopTopBar: string; mobileTopBar: string } {
  if (compactChrome) {
    return { sidebar: 'hidden', sheet: 'hidden', menuButton: 'hidden', desktopTopBar: 'hidden', mobileTopBar: 'hidden' }
  }
  return { sidebar: 'hidden @min-[1024px]/app:flex @min-[1024px]/app:relative @min-[1024px]/app:z-auto', sheet: '@min-[1024px]/app:hidden', menuButton: '@min-[1024px]/app:hidden', desktopTopBar: '@min-[761px]/app:flex', mobileTopBar: '@min-[761px]/app:hidden' }
}
