// The bulk bar's action model: what an action is and which ones show as buttons. Pure, so the split is tested apart from the bar.

export interface BulkMenuItem {
  label: string
  onSelect: () => void
}

export interface BulkAction {
  id: string
  label: string
  /** Quiet danger: starts a destructive action; its confirm is the one filled red button. */
  danger?: boolean
  onSelect?: () => void
  /** Choices in a menu opened by the action's button. */
  menu?: BulkMenuItem[]
}

export const BULK_BUTTON_LIMIT = 4

export function splitBulkActions(actions: BulkAction[]): { buttons: BulkAction[]; more: BulkAction[] } {
  if (actions.length <= BULK_BUTTON_LIMIT) return { buttons: actions, more: [] }
  return { buttons: actions.slice(0, BULK_BUTTON_LIMIT - 1), more: actions.slice(BULK_BUTTON_LIMIT - 1) }
}
