import type { ColumnState } from '@/lib/ui-store'
import type { FilterState } from '@/lib/list-filters'
import type { RecordView } from './record-views'

export type SavedViewDensity = 'comfortable' | 'compact'

/** What a saved view keeps: the view type, filters, sort, columns and density. */
export interface ViewSnapshot {
  view: RecordView
  filters: FilterState
  /** The sort the list uses, as the list's `orderBy` text. */
  sort: string
  columns: ColumnState
  density: SavedViewDensity
}

/** A named view the person saved for one record type on this device. */
export interface SavedRecordView extends ViewSnapshot {
  id: string
  name: string
  /** Shared with everyone in the workspace. Set only once a sharing API exists. */
  shared: boolean
}

export const SAVED_VIEW_NAME_LIMIT = 40

/** The localStorage key for one record type on one site. The site prefix is empty on a host-routed site. */
export function savedViewsKey(site: string, doctype: string): string {
  return `undakit.record-views.${site || 'default'}.${doctype}`
}

function isSnapshot(value: unknown): value is ViewSnapshot {
  if (typeof value !== 'object' || value === null) return false
  const candidate = value as Partial<Record<keyof ViewSnapshot, unknown>>
  return typeof candidate.view === 'string' && typeof candidate.sort === 'string' && typeof candidate.filters === 'object' && candidate.filters !== null
    && typeof candidate.columns === 'object' && candidate.columns !== null && (candidate.density === 'comfortable' || candidate.density === 'compact')
}

/** The saved views stored under the key. A missing, unreadable or malformed value reads as none. */
export function readSavedRecordViews(key: string): SavedRecordView[] {
  try {
    const parsed: unknown = JSON.parse(window.localStorage.getItem(key) ?? '[]')
    if (!Array.isArray(parsed)) return []
    return parsed.filter((item): item is SavedRecordView => isSnapshot(item) && typeof (item as SavedRecordView).id === 'string' && typeof (item as SavedRecordView).name === 'string')
  } catch {
    return []
  }
}

/** Stores the saved views under the key. Returns false when the browser refuses the write (private mode, full storage). */
export function writeSavedRecordViews(key: string, views: readonly SavedRecordView[]): boolean {
  try {
    window.localStorage.setItem(key, JSON.stringify(views))
    return true
  } catch {
    return false
  }
}

/** The error a view name shows, or '' when the name can be used. Names are unique per record type, ignoring case. */
export function savedViewNameError(name: string, views: readonly SavedRecordView[], editingId?: string): string {
  const trimmed = name.trim()
  if (trimmed === '') return 'Give the view a name.'
  if (trimmed.length > SAVED_VIEW_NAME_LIMIT) return `Use ${SAVED_VIEW_NAME_LIMIT} characters or fewer.`
  const taken = views.some((view) => view.id !== editingId && view.name.toLowerCase() === trimmed.toLowerCase())
  return taken ? `You already have a view called ${trimmed}.` : ''
}

/** Whether the current view has changed since it was saved. */
export function isSavedViewDirty(saved: SavedRecordView, current: ViewSnapshot): boolean {
  return saved.view !== current.view || saved.density !== current.density || saved.sort !== current.sort
    || JSON.stringify(saved.filters) !== JSON.stringify(current.filters)
    || JSON.stringify(saved.columns) !== JSON.stringify(current.columns)
}

function newSavedViewId(now: number = Date.now()): string {
  return `v${now.toString(36)}${Math.random().toString(36).slice(2, 7)}`
}

/** A saved view built from the current state, under the name the person gave. Not shared until a sharing API exists. */
export function newSavedView(name: string, snapshot: ViewSnapshot): SavedRecordView {
  return { ...snapshot, id: newSavedViewId(), name: name.trim(), shared: false }
}
