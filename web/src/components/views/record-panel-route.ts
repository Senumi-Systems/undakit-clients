import { createContext, useSyncExternalStore } from 'react'
import { parseRecordViewParam, type RecordView } from './record-views'

/** The record panel's split column (spec R1); the list keeps the space to its left. */
export const RECORD_PANEL_WIDTH = 600
const RECORD_NAME_MAX = 140

/** Validates the `record` search param: the name of one record, or undefined when absent or malformed. */
export function parseRecordParam(value: unknown): string | undefined {
  if (typeof value !== 'string' || value === '' || value.length > RECORD_NAME_MAX) return undefined
  return value.trim() === value ? value : undefined
}

/** The list route's search: the open record, and whether the panel opens to a new record or in edit mode. */
export interface RecordListSearch {
  record?: string
  new?: true
  /** The day, or day and time, a new record starts on (`?on=`), set when a calendar starts one. */
  on?: string
  edit?: true
  /** The list's view (`?view=`); absent means Grid. */
  view?: RecordView
}

const CREATE_ON_PATTERN = /^\d{4}-\d{2}-\d{2}(?:[T ]\d{2}:\d{2}(?::\d{2})?)?$/

/** Validates the `on` search param: a day or a day and time. Anything else is dropped. */
export function parseCreateOn(value: unknown): string | undefined {
  return typeof value === 'string' && CREATE_ON_PATTERN.test(value) ? value : undefined
}

function parseFlag(value: unknown): true | undefined {
  return value === true || value === 'true' || value === '1' ? true : undefined
}

/** Validates the list route's search. Malformed values are dropped, so a bad link opens the plain list. */
export function parseRecordListSearch(search: Record<string, unknown>): RecordListSearch {
  return { record: parseRecordParam(search.record), new: parseFlag(search.new), on: parseCreateOn(search.on), edit: parseFlag(search.edit), view: parseRecordViewParam(search.view) }
}

/** The open record as the list route holds it in the URL. `replace` keeps the history entry, so Back still leaves the list. */
export interface RecordPanelRoute {
  name: string | null
  setName: (name: string | null, options: { replace: boolean }) => void
  /** The panel opens to a new record of the list's DocType. */
  creating?: boolean
  /** The value a new record's date field starts with, when a calendar started it. */
  createOn?: string
  /** Opens the panel to a new record, optionally starting its date field on the given value. */
  startCreate?: (on?: string) => void
  /** The open record opens in edit mode (a link to the record's edit route). */
  editing?: boolean
}

/** Provided by the list route; without it the list keeps the open record in component state. */
export const RecordPanelRouteContext = createContext<RecordPanelRoute | null>(null)

/** Width of the app root (`data-app-root`, the `@container/app`) below which an open record overlays the list. */
export const SPLIT_MIN_WIDTH = 1280
const APP_ROOT_SELECTOR = '[data-app-root]'

/** True when the app is wide enough for an open record to take a split column. */
export function isSplitWidth(width: number): boolean {
  return width >= SPLIT_MIN_WIDTH
}

function appRoot(): HTMLElement | null {
  return document.querySelector<HTMLElement>(APP_ROOT_SELECTOR)
}

// Watches the app root, not the viewport: a phone in "Desktop site" mode lays the root out at its own width (zoomed), so it never splits.
function subscribeSplit(onChange: () => void): () => void {
  const root = appRoot()
  if (root && typeof ResizeObserver === 'function') {
    const observer = new ResizeObserver(onChange)
    observer.observe(root)
    return () => observer.disconnect()
  }
  window.addEventListener('resize', onChange)
  return () => window.removeEventListener('resize', onChange)
}

/** App root layout width in CSS px (clientWidth ignores the root's zoom transform); the window width when there is no root. */
export function appRootWidth(): number {
  return appRoot()?.clientWidth ?? window.innerWidth
}

function isSplitApp(): boolean {
  return isSplitWidth(appRootWidth())
}

/** True when the app root is at least 1280px wide, where an open record takes a split column instead of overlaying the list. */
export function useSplitView(): boolean {
  return useSyncExternalStore(subscribeSplit, isSplitApp, () => false)
}
