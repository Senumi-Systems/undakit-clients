/** How far the assistant may act on its own for one kind of action. */
export type AutonomyLevel = 'do_and_report' | 'ask_first' | 'suggest_only' | 'never'

export const autonomyLevels: readonly { value: AutonomyLevel; label: string }[] = [
  { value: 'do_and_report', label: 'Do and report' },
  { value: 'ask_first', label: 'Ask first' },
  { value: 'suggest_only', label: 'Suggest only' },
  { value: 'never', label: 'Never' },
]

export interface AutonomyKind {
  id: string
  label: string
  /** Owner default. The Engine has no autonomy setting yet, so these are what every workspace gets. */
  defaultLevel: AutonomyLevel
}

export const autonomyKinds: readonly AutonomyKind[] = [
  { id: 'read', label: 'Read records and reports', defaultLevel: 'do_and_report' },
  { id: 'draft', label: 'Draft messages and documents', defaultLevel: 'do_and_report' },
  { id: 'suggest-prices', label: 'Suggest price changes', defaultLevel: 'suggest_only' },
  { id: 'send', label: 'Send WhatsApp, SMS or email', defaultLevel: 'ask_first' },
  { id: 'write', label: 'Create or edit records', defaultLevel: 'ask_first' },
  { id: 'prices', label: 'Change prices or discounts', defaultLevel: 'suggest_only' },
  { id: 'payments', label: 'Record payments', defaultLevel: 'ask_first' },
  { id: 'delete', label: 'Delete anything', defaultLevel: 'never' },
]
