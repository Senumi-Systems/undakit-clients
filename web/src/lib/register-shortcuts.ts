/**
 * Register keyboard shortcuts: the single keymap table. Only non-printable keys are bound
 * (function keys, or Ctrl plus a named key), so a keyboard-wedge scanner, which types
 * printable characters and a plain Enter, is never intercepted. Plain Enter and Tab are
 * never bound. Labels live here so they can be translated in one place.
 *
 * Browser notes: F1, F3 and F5 have browser meanings (help, find, reload); the register
 * consumes them only while it is mounted and no dialog is open. Ctrl+W, Ctrl+T, Ctrl+N and
 * Ctrl+Tab are reserved by browsers and are not used.
 */
export type ShortcutAction = 'charge' | 'exact' | 'hold' | 'recall' | 'voidLast' | 'incrementLast' | 'decrementLast' | 'help'

export interface KeyChord {
  /** KeyboardEvent.key value. */
  key: string
  ctrl?: boolean
}

export interface Shortcut {
  action: ShortcutAction
  chords: readonly KeyChord[]
  label: string
}

export const SHORTCUTS: readonly Shortcut[] = [
  { action: 'charge', chords: [{ key: 'F4' }, { key: 'F9' }, { key: 'Enter', ctrl: true }], label: 'Take payment for the sale' },
  { action: 'exact', chords: [{ key: 'F5' }], label: 'Exact amount' },
  { action: 'hold', chords: [{ key: 'F2' }], label: 'Hold the cart' },
  { action: 'recall', chords: [{ key: 'F3' }], label: 'Recall a held cart' },
  { action: 'voidLast', chords: [{ key: 'Backspace', ctrl: true }], label: 'Void the last line' },
  { action: 'incrementLast', chords: [{ key: 'ArrowUp', ctrl: true }], label: 'Add one to the last line' },
  { action: 'decrementLast', chords: [{ key: 'ArrowDown', ctrl: true }], label: 'Remove one from the last line' },
  { action: 'help', chords: [{ key: 'F1' }], label: 'Show these shortcuts' },
]

export const chordLabel = (chord: KeyChord) => (chord.ctrl ? `Ctrl+${chord.key.replace('Arrow', '')}` : chord.key)

/** Attributes that mark a control as the target of a shortcut and show its key as a hint. */
export function shortcutProps(action: ShortcutAction) {
  const chord = SHORTCUTS.find((shortcut) => shortcut.action === action)?.chords[0]
  const label = chord ? chordLabel(chord) : undefined
  return { 'data-shortcut': action, 'data-shortcut-key': label, 'aria-keyshortcuts': chord?.ctrl ? `Control+${chord.key}` : label }
}

type KeyEventLike = Pick<KeyboardEvent, 'key' | 'ctrlKey' | 'altKey' | 'metaKey' | 'shiftKey'>

/** The action bound to a key event, or undefined. Exact modifier match; Alt, Meta and Shift never match. */
export function matchShortcut(event: KeyEventLike): ShortcutAction | undefined {
  if (event.altKey || event.metaKey || event.shiftKey) return undefined
  return SHORTCUTS.find((shortcut) => shortcut.chords.some((chord) => chord.key === event.key && Boolean(chord.ctrl) === event.ctrlKey))?.action
}
