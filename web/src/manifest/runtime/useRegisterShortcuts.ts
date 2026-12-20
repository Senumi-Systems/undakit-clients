import { useEffect, useRef } from 'react'
import { matchShortcut, type ShortcutAction } from '@/lib/register-shortcuts'

export type ShortcutHandlers = Partial<Record<ShortcutAction, () => void>>

const EDITABLE = 'input, textarea, select, [contenteditable="true"]'
const REGISTER_SHEET = '[data-register-region]'
const DIALOG = `[role="dialog"]:not(${REGISTER_SHEET}), [aria-modal="true"]:not(${REGISTER_SHEET})`
const NEEDS_EMPTY_FIELD: readonly ShortcutAction[] = ['voidLast', 'incrementLast', 'decrementLast']
const REPEATABLE: readonly ShortcutAction[] = ['incrementLast', 'decrementLast']

/** Click the enabled control a screen marked with data-shortcut; the control's own handler runs. */
function clickControl(action: string): boolean {
  const control = document.querySelector<HTMLElement>(`[data-shortcut="${action}"]:not(:disabled)`)
  control?.click()
  return Boolean(control)
}

/**
 * Registers the register keyboard shortcuts for as long as the caller is mounted. An action
 * runs its handler, or else clicks the enabled control marked data-shortcut="<action>", so
 * the existing handlers do the work. Nothing runs while a dialog other than the register's
 * own cart sheet is open (except help, which toggles), nor while a field inside that sheet is
 * being edited. Esc only returns focus to the scan field; sheets close themselves on Esc.
 * Ctrl+Backspace and Ctrl+Arrow keep their text-editing meaning in a field that has text.
 */
export function useRegisterShortcuts(handlers: ShortcutHandlers): void {
  const latest = useRef(handlers)
  useEffect(() => { latest.current = handlers })

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.isComposing) return
      const target = event.target instanceof Element ? event.target : null
      const dialogOpen = Boolean(document.querySelector(DIALOG))
      if (event.key === 'Escape') {
        if (!dialogOpen && !document.querySelector('[aria-modal="true"]')) document.querySelector<HTMLElement>('[data-scan-field]')?.focus({ preventScroll: true })
        return
      }
      const action = matchShortcut(event)
      if (!action) return
      if (dialogOpen && action !== 'help') return
      if (target?.closest(EDITABLE) && target.closest('[aria-modal="true"]')) return
      if (NEEDS_EMPTY_FIELD.includes(action) && target?.closest(EDITABLE) && (target as HTMLInputElement).value) return
      event.preventDefault()
      if (event.repeat && !REPEATABLE.includes(action)) return
      if (action === 'charge' && clickControl('complete')) return
      const handler = latest.current[action]
      if (handler) handler()
      else clickControl(action)
    }
    document.addEventListener('keydown', onKeyDown)
    return () => document.removeEventListener('keydown', onKeyDown)
  }, [])
}
