import type { RealtimeEvent } from './realtime'

const storagePrefix = 'undakit.notifications.v1:'

export function readTenantNotifications(scope: string): RealtimeEvent[] {
  try {
    const value: unknown = JSON.parse(localStorage.getItem(storagePrefix + encodeURIComponent(scope)) || '[]')
    if (!Array.isArray(value)) return []
    return value.filter((item): item is RealtimeEvent =>
      Boolean(item && typeof item === 'object' && typeof item.id === 'string' &&
        typeof item.title === 'string' && typeof item.message === 'string' &&
        typeof item.occurred_at === 'string')).slice(0, 50)
  } catch {
    return []
  }
}

export function writeTenantNotifications(scope: string, notifications: RealtimeEvent[]): void {
  try {
    localStorage.setItem(storagePrefix + encodeURIComponent(scope), JSON.stringify(notifications.slice(0, 50)))
  } catch {
    // Browser storage is optional; live notifications remain in memory.
  }
}
