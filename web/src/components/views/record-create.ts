/** Window event asking the record table of one DocType to start a new record. The list header button and the N key send it. */
export const RECORD_CREATE_EVENT = 'undakit:record-create'

export function requestRecordCreate(doctype: string) {
  window.dispatchEvent(new CustomEvent(RECORD_CREATE_EVENT, { detail: { doctype } }))
}

/**
 * What a record table does with a create request: open its quick-entry rows, go to the new-record form, or ignore it.
 * A touch phone always gets the form: quick entry is a row of grid cells, too narrow there for its pickers to show a name.
 */
export function recordCreateAction(requested: string, doctype: string, access: { canCreate: boolean; canQuickCreate: boolean; compact: boolean; touchPhone: boolean }): 'quick_entry' | 'new_form' | null {
  if (!access.canCreate || access.compact || requested !== doctype) return null
  return access.canQuickCreate && !access.touchPhone ? 'quick_entry' : 'new_form'
}

/** Whether the grid's quick-entry row is on screen; it is hidden where the grid gives way to cards. */
export function quickEntryRowVisible(row: HTMLElement | null | undefined): boolean {
  return Boolean(row && row.getClientRects().length > 0)
}
