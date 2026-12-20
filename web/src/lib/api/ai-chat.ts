import { api } from './client'

/** The page or record the assistant is working on. Engine keys the durable transcript by these. */
export interface AIChatContext {
  pathname?: string
  shellMode?: string
  doctype?: string
  documentName?: string
}

export interface AIChatMessage {
  role: 'user' | 'assistant'
  content: string
  /** The run that wrote the message. Cards and choices restored from the transcript are placed by it. */
  run_id?: string
  /** Answer cards of an assistant reply, as the Engine drew them from its query results. Never recomputed here. */
  cards?: AnswerCard[]
  /** Set when the assistant reply is a clarifying question: the reply text is the question. */
  choices?: ChoiceQuestion
}

/** One answer card. Every figure is printed by the Engine: the UI shows these strings as they come. */
export interface AnswerCard {
  /** "number", "table" or "building" (history still building: no figure). */
  kind: 'number' | 'table' | 'building' | (string & {})
  label: string
  verified: boolean
  /** The record type the question reads, and its catalog label ("records" when unknown): "Sales", "Stock moves". */
  record_type?: string
  record_type_label?: string
  /** How value, previous and rows print: "currency" (with currency, the site code), "percent" or "number". */
  unit?: 'currency' | 'percent' | 'number' | (string & {})
  currency?: string
  /** Set on a building card: the share of the history already built, from 0 to 1. */
  progress?: number
  /** Set when the caller reads only their own records, for example "Only your own records". */
  scope_note?: string
  value?: string
  /** "▲ 8.4% on the week before", "▼ 2.0% on the week before", or "—". */
  change?: string
  previous?: string
  /** What previous is, as the card prints it before the value: "Week before". Absent: the change line's words. */
  previous_label?: string
  /** One value per day of the period, for a number card of 31 days or fewer. Drawn as bars; never shown as numbers. */
  sparkline?: string[]
  rows?: AnswerRow[]
  meta: AnswerMeta
  actions?: AnswerAction[]
}

export interface AnswerRow {
  label: string
  value: string
}

export interface AnswerMeta {
  period: string
  compared?: string
  zone: string
  /** The tenant's IANA zone name, for drill times. */
  time_zone?: string
  day_ends: string
  as_of: string
  /** Set on a table that cuts its rows: "Top 5 of 12". */
  shown?: number
  total?: number
}

export interface AnswerAction {
  /** "open_in_insights", "see_records", "save_as_report" or "pin_to_dashboard". */
  kind: string
  label: string
  /** The request the button repeats: a drill, or the question a saved report or pin keeps. */
  question: unknown
  /** The report visibilities a save may choose: "shop" only for the administrator. */
  visibility?: string[]
}

export interface ChoiceOption {
  label: string
  hint: string
}

export interface ChoiceQuestion {
  question: string
  /** Two to four choices, the most common meaning first. */
  choices: ChoiceOption[]
}

/** A card set or a clarifying question stored beside a reply. Its content is the card record or the choice question. */
export interface AnswerAttachment {
  run_id: string
  kind: 'card' | 'choices' | (string & {})
  content: unknown
}

export interface AIChatConversation {
  conversation_id?: string
  messages: AIChatMessage[]
  last_run_id?: string
  /** The cards and clarifying questions of the transcript, in order. */
  attachments?: AnswerAttachment[]
}

export interface AIChatReply {
  reply: string
  /** What the assistant did, in past tense, as the Engine words it. */
  action?: string
  run_id?: string
  /** "cancelled" when the run was stopped (here or on another device); `reply` is then empty. */
  status?: 'cancelled'
  cards?: AnswerCard[]
  choices?: ChoiceQuestion
}

/** One agent run of the signed-in person, as the Engine lists it. */
export interface AIRun {
  id: string
  status: AIRunStatus | (string & {})
  created_at: string
  completed_at: string | null
  cancelled_at: string | null
  summary: string
  asked_by: string
  approved_by: string[]
}

export type AIRunStatus = 'planning' | 'in_progress' | 'pending_approval' | 'partial' | 'completed' | 'failed' | 'cancelled'

const crockford = '0123456789ABCDEFGHJKMNPQRSTVWXYZ'

/** A new run id: a ULID (48-bit millisecond time, 80 random bits), so ids sort by creation time. */
export function newRunId(now: number = Date.now()): string {
  let time = ''
  let ms = now
  for (let i = 0; i < 10; i++) {
    time = crockford[ms % 32] + time
    ms = Math.floor(ms / 32)
  }
  // 10 random bytes are exactly 16 groups of 5 bits.
  let bits = 0
  let acc = 0
  let random = ''
  for (const byte of crypto.getRandomValues(new Uint8Array(10))) {
    acc = ((acc << 8) | byte) & 0xffff
    bits += 8
    while (bits >= 5) {
      bits -= 5
      random += crockford[(acc >> bits) & 31]
    }
  }
  return time + random
}

/** The signed-in user's transcript for this page or record. */
export function fetchAIChatConversation(context: AIChatContext) {
  return api.get<AIChatConversation>('/api/v1/ai/chat', { ...context })
}

/**
 * Sends one new turn; the Engine keeps the history. `runId` names the run so it can be cancelled.
 * The signal stops waiting on this device, not the run: use cancelAIRun to stop the run.
 */
export function sendAIChatMessage(message: string, context: AIChatContext, options: { runId?: string; signal?: AbortSignal } = {}) {
  return api.post<AIChatReply>('/api/v1/ai/chat', { message, context, run_id: options.runId }, options.signal)
}

/** Stops a run of the signed-in person. 404: not found (or an Engine without runs). 409: already finished. */
export function cancelAIRun(runId: string) {
  return api.post<{ run_id: string; status: 'cancelled' }>(`/api/v1/ai/runs/${encodeURIComponent(runId)}/cancel`)
}

/** The signed-in person's runs, newest first. */
export async function listAIRuns({ limit = 50, offset = 0 }: { limit?: number; offset?: number } = {}): Promise<{ runs: AIRun[]; total: number }> {
  const envelope = await api.getEnvelope<AIRun[]>('/api/v1/ai/runs', { limit, offset })
  return { runs: envelope.data, total: envelope.meta?.total ?? 0 }
}
