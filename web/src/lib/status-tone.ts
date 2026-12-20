import type { BadgeTone } from '@/components/ui/primitives'
import type { Workflow } from '@/types/undakit'

export interface StatusToneSource {
  workflow?: Pick<Workflow, 'states'> | null
  docStatus?: number | null
}

// Workflow state `style` values from config, plus common colour names.
const styleTone: Partial<Record<string, BadgeTone>> = {
  default: 'neutral',
  neutral: 'neutral',
  grey: 'neutral',
  gray: 'neutral',
  info: 'info',
  blue: 'info',
  success: 'success',
  green: 'success',
  warning: 'warning',
  orange: 'warning',
  yellow: 'warning',
  amber: 'warning',
  danger: 'danger',
  red: 'danger',
}

// System status when no workflow state sets a tone: 0 Draft, 1 Submitted, 2 Cancelled.
const docStatusTone: Partial<Record<number, BadgeTone>> = { 0: 'neutral', 1: 'info', 2: 'danger' }

// Tone for a status value. Config wins: the matching workflow state's style. Otherwise doc_status. Never matches on business words.
export function statusTone(value: unknown, source: StatusToneSource): BadgeTone {
  const state = value == null ? undefined : source.workflow?.states.find((item) => item.state === String(value))
  const configured = state ? styleTone[String(state.style).toLowerCase()] : undefined
  if (configured) return configured
  if (source.docStatus != null) return docStatusTone[source.docStatus] ?? 'neutral'
  return 'neutral'
}
