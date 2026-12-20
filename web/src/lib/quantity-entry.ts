const MAX_ENTRY_LENGTH = 9

/** Applies one keypad key to the quantity text. Entries stay strings so decimals are never float-rounded while typing. */
export function applyKey(entry: string, key: string): string {
  if (key === 'clear') return ''
  if (key === 'back') return entry.slice(0, -1)
  if (entry.length >= MAX_ENTRY_LENGTH) return entry
  if (key === '.') return entry.includes('.') ? entry : `${entry || '0'}.`
  if (!/^\d$/.test(key)) return entry
  return entry === '0' ? key : entry + key
}

/** Blank or lone-point entries are zero, which removes the line. */
export function entryQuantity(entry: string): number {
  const value = Number(entry)
  return Number.isFinite(value) ? value : 0
}
