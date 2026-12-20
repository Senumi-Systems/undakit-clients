import type { Field, Workflow } from '@/types/undakit'
import { panelActions } from './record-panel-model'

/** The statuses a record may move to from its current status: the record panel's own transitions, in workflow order. */
export function boardMoveTargets(workflow: Workflow | undefined, from: string, roles: readonly string[] | undefined): string[] {
  return panelActions(workflow, from, roles).map((action) => action.transition.to)
}

/** The short reason a column refuses a dragged card, shown while dragging: "Not from Draft". */
export function boardBlockedReason(from: string): string {
  return `Not from ${from}`
}

/** Why a move is refused, and what to do instead; '' when the move is allowed or the card is already there. */
export function boardRefusal(from: string, to: string, targets: readonly string[]): string {
  if (from === to || targets.includes(to)) return ''
  if (targets.length === 0) return `${boardBlockedReason(from)}. Open the record to change its status.`
  return `${boardBlockedReason(from)}. Move to ${joinOr(targets)} instead.`
}

function joinOr(words: readonly string[]): string {
  if (words.length <= 1) return words.join('')
  return `${words.slice(0, -1).join(', ')} or ${words[words.length - 1]}`
}

/** The fields the board can group into swimlanes: every visible Select or Link field that is not the status. */
export function boardLaneFields(fields: readonly Field[], stateField: string): Field[] {
  return fields.filter((field) => (field.fieldtype === 'Select' || field.fieldtype === 'Link') && field.fieldname !== stateField && !field.hidden && !field.computed)
}

export interface BoardLane<T> {
  key: string
  label: string
  rows: T[]
}

/** Groups rows by a field, lanes in first-seen order, the empty lane last. */
export function boardLanes<T extends Record<string, unknown>>(rows: readonly T[], fieldname: string, emptyLabel: string): BoardLane<T>[] {
  const lanes = new Map<string, BoardLane<T>>()
  for (const row of rows) {
    const key = row[fieldname] == null || row[fieldname] === '' ? '' : String(row[fieldname])
    const lane = lanes.get(key) ?? { key, label: key || emptyLabel, rows: [] }
    lane.rows.push(row)
    lanes.set(key, lane)
  }
  return [...lanes.values()].sort((a, b) => Number(a.key === '') - Number(b.key === ''))
}

/** How many records a column is over its limit by; 0 when there is no limit or it is within it. */
export function boardOverLimit(total: number, limit: number | undefined): number {
  return limit !== undefined && total > limit ? total - limit : 0
}

/** Dot colour for a column, from its status tone. */
export const boardDotClass: Record<'neutral' | 'info' | 'success' | 'warning' | 'danger', string> = {
  neutral: 'bg-ws-slate',
  info: 'bg-ws-info-ink',
  success: 'bg-ws-success-ink',
  warning: 'bg-ws-amber-ink',
  danger: 'bg-ws-red',
}
