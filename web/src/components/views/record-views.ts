import { createContext } from 'react'
import type { DocTypeSchema, Field, Workflow } from '@/types/undakit'
import type { DesignIconName } from '@/components/ui/design-icons'

/** The ways a record list can be seen. Grid is the table; the others are the same records laid out differently. */
export type RecordView = 'grid' | 'cards' | 'board' | 'calendar'

const RECORD_VIEWS: readonly RecordView[] = ['grid', 'board', 'calendar', 'cards']

const BUILT_RECORD_VIEWS: ReadonlySet<RecordView> = new Set<RecordView>(['grid', 'board', 'calendar', 'cards'])

export const RECORD_VIEW_META: Record<RecordView, { label: string; icon: DesignIconName }> = {
  grid: { label: 'Grid', icon: 'table' },
  cards: { label: 'Cards', icon: 'cards' },
  board: { label: 'Board', icon: 'kanban' },
  calendar: { label: 'Calendar', icon: 'cal' },
}

/** Validates the `view` search param. Anything but a known view name is dropped, so the list falls back to Grid. */
export function parseRecordViewParam(value: unknown): RecordView | undefined {
  return RECORD_VIEWS.find((view) => view === value)
}

/** The first Date or Datetime field: the one a calendar lays records out by. TODO(design-data): a calendar-date flag in config, if the owner wants one. */
export function calendarDateField(fields: readonly Field[]): Field | undefined {
  return fields.find((field) => (field.fieldtype === 'Date' || field.fieldtype === 'Datetime') && !field.hidden)
}

/**
 * The views a record type supports, in tab order. Grid and Cards always;
 * Board needs a workflow with states; Calendar needs a workflow and a date field.
 */
export function supportedRecordViews(schema: DocTypeSchema | undefined, workflow: Workflow | undefined = schema?.workflow): RecordView[] {
  const hasStatuses = (workflow?.states.length ?? 0) > 0
  const hasCalendar = hasStatuses && schema !== undefined && calendarDateField(schema.doctype.fields) !== undefined
  return RECORD_VIEWS.filter((view) => view === 'grid' || view === 'cards' || (view === 'board' ? hasStatuses : hasCalendar))
}

/** The views this build can render, out of the ones a record type supports. These are the tabs the page shows. */
export function visibleRecordViews(supported: readonly RecordView[]): RecordView[] {
  return supported.filter((view) => BUILT_RECORD_VIEWS.has(view))
}

/** The view a list shows: the requested one when it is among the allowed views, else Grid. */
export function resolveRecordView(requested: RecordView | undefined, allowed: readonly RecordView[]): RecordView {
  return allowed.find((view) => view === requested) ?? 'grid'
}

/** The list route's view, provided by the list page so the table and the tabs share one answer. */
export interface RecordViewRoute {
  view: RecordView
  views: readonly RecordView[]
  setView: (view: RecordView) => void
}

export const RecordViewRouteContext = createContext<RecordViewRoute | null>(null)
