// Rules for Ask Assistant answer cards: which actions a card shows, how its change line reads, and the bars of its
// sparkline. Every figure comes from the Engine; this file only chooses how the card's own strings are drawn.
// Kept out of the component file so it exports only components.
import type { MetricDrillRequest } from '@/lib/api/insights'
import type { SavedQuestion } from '@/lib/api/explore'
import type { DrillTarget } from '@/components/drill/drill-model'
import type { ValueUnit } from '@/components/ui/bar-chart-model'
import type { AnswerAction, AnswerCard } from '@/lib/api/ai-chat'

/** The actions a card may show. */
const SHOWN_ACTIONS = ['open_in_insights', 'see_records', 'save_as_report', 'pin_to_dashboard'] as const

/**
 * The card's buttons the UI draws, in the order the Engine gave them. Anything else is left out, and so is a drill
 * with no request and an Explore link with no question.
 */
export function cardActions(card: AnswerCard): AnswerAction[] {
  return (card.actions ?? []).filter((action) => SHOWN_ACTIONS.some((kind) => kind === action.kind) && hasUsableQuestion(card, action))
}

function hasUsableQuestion(card: AnswerCard, action: AnswerAction): boolean {
  if (action.kind === 'see_records') return drillTargetOf(card, action) !== undefined
  if (action.kind === 'open_in_insights') return isRecord(action.question)
  return true
}

/** A save may name the whole shop only when the Engine lists "shop" among the visibilities. */
export function canShareReport(action: AnswerAction): boolean {
  return action.visibility?.includes('shop') ?? false
}

/** The change line's tone, read from the arrow the Engine printed. Colour never stands alone: the arrow is always there. */
export function changeTone(change: string | undefined): 'up' | 'down' | 'none' {
  if (change?.startsWith('▲')) return 'up'
  if (change?.startsWith('▼')) return 'down'
  return 'none'
}

/** The badge a card's label row shows: a checked metric from the pack, or a metric from someone's saved report. */
export function verifiedBadge(verified: boolean): { text: string; tone: 'checked' | 'unverified' } {
  return verified ? { text: 'Checked metric', tone: 'checked' } : { text: 'Not a checked metric', tone: 'unverified' }
}

/**
 * Bar heights, in percent of the tallest day, for the sparkline. The values are the Engine's; the heights only place
 * them. A value that is not a number draws no bar.
 */
export function sparkBars(values: readonly string[]): number[] {
  const numbers = values.map((value) => Number(value))
  const top = Math.max(0, ...numbers.map((value) => (Number.isFinite(value) ? value : 0)))
  return numbers.map((value) => (Number.isFinite(value) && top > 0 ? Math.max(0, (value / top) * 100) : 0))
}

/** Whether a card's figures are money, from the card's unit. The value string is never parsed for its currency. */
export function valueUnitOf(card: AnswerCard): ValueUnit {
  return card.unit === 'currency' ? 'money' : 'count'
}

/** The record type's name as the save dialog and the share choice read it: "Sales", or "Records" when the Engine has no label. */
export function recordTitleOf(card: AnswerCard): string {
  const label = card.record_type_label?.trim() ?? ''
  if (label === '') return 'Records'
  return label.charAt(0).toUpperCase() + label.slice(1)
}

/** The name of the period before, as the Engine gives it ("Week before"). Without it, the change line's words, else "Period before". */
export function previousLabelOf(card: AnswerCard): string {
  if (card.previous_label) return card.previous_label
  return card.change?.includes('on the week before') ? 'Week before' : 'Period before'
}

/** The building card's line: the Engine's progress as a whole percent. Without a progress, the Engine's own line. */
export function buildingLineOf(card: AnswerCard): string | undefined {
  if (card.progress === undefined || !Number.isFinite(card.progress)) return card.change
  return `Still building history: ${String(Math.round(card.progress * 100))}% done`
}

/** The drill a "See the records" button opens, from the request the Engine gave the button. Times read in the shop's zone. */
export function drillTargetOf(card: AnswerCard, action: AnswerAction): DrillTarget | undefined {
  const request = asDrillRequest(action.question)
  if (!request) return undefined
  return { heading: card.label, rangeText: card.meta.period, request, unit: valueUnitOf(card), timeZone: card.meta.time_zone ?? '' }
}

/** The saved question a save or a pin keeps, as the Engine gave it. */
export function savedQuestionOf(action: AnswerAction): SavedQuestion {
  return isRecord(action.question) ? action.question : {}
}

function asDrillRequest(value: unknown): MetricDrillRequest | undefined {
  if (!isRecord(value) || typeof value.from !== 'string' || typeof value.to !== 'string') return undefined
  return { metric: typeof value.metric === 'string' ? value.metric : undefined, from: value.from, to: value.to }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}
