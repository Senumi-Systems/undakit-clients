// Rules for pinning an Explore question to a dashboard: the limit, what is full, and the words for a refusal.
// Kept out of the component files so they export only components.
import { UndakitApiError } from '@/lib/api/client'
import type { DashboardDefinition } from '@/lib/api/insights'

/** Four pins a dashboard; the Engine refuses a fifth with dashboards.pin_limit. */
export const PIN_LIMIT = 4

/** A dashboard at the limit takes no more pins. */
export function isFull(dashboard: DashboardDefinition | undefined): boolean {
  return (dashboard?.pinned?.length ?? 0) >= PIN_LIMIT
}

/** The dashboard the picker starts on: the first one with room for a tile. */
export function startDashboard(dashboards: readonly DashboardDefinition[]): DashboardDefinition | undefined {
  return dashboards.find((item) => !isFull(item)) ?? dashboards.at(0)
}

/** The limit in words: what is full, and what to do about it. */
export function limitText(dashboard: string): string {
  return `${dashboard} already has ${String(PIN_LIMIT)} pinned tiles. Unpin one there first.`
}

/** The words for a refused pin: the limit the Engine named, or a plain retry. */
export function failureText(error: unknown, dashboard: string): string {
  if (error instanceof UndakitApiError && error.code === 'dashboards.pin_limit') return limitText(dashboard)
  return 'Couldn’t pin the tile. Try again.'
}
