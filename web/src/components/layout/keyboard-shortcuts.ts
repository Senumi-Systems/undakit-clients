export type KeyboardShortcut = { keys: string; action: string }

/** Shortcuts Studio handles today. Add an entry only with the handler that implements it. */
export const KEYBOARD_SHORTCUTS: readonly KeyboardShortcut[] = [
  { keys: 'Ctrl K', action: 'Search records, modules, and screens' },
  { keys: '[', action: 'Collapse or expand the sidebar' },
  { keys: 'Ctrl J', action: 'Ask Assistant' },
  { keys: 'N', action: 'New record on a list' },
  { keys: '?', action: 'Show keyboard shortcuts' },
]

/** True while the user types: their keys belong to the field, not to a shortcut. */
export function isTypingTarget(target: EventTarget | null) {
  if (!(target instanceof HTMLElement)) return false
  if (['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName)) return true
  return target.isContentEditable || target.closest('[contenteditable]:not([contenteditable="false"])') !== null
}
