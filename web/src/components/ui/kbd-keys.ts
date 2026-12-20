// Printed names for keys that have a shorter or symbolic cap.
const printedNames: Record<string, string> = {
  Enter: '↵',
  Escape: 'Esc',
  Control: 'Ctrl',
}

export const isMacPlatform = () => typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform)

/** The printed name of one key: Ctrl becomes ⌘ on a Mac, Enter becomes ↵, Escape becomes Esc. */
export function printedKeyName(key: string, mac = isMacPlatform()): string {
  if ((key === 'Control' || key === 'Ctrl') && mac) return '⌘'
  return printedNames[key] ?? key
}
