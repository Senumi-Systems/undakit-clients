// Sort levels of a record list. The list API takes `field ASC, field DESC` (up to three levels here),
// so the sort panel, the header arrows and the button label all read the same parsed levels.

export type SortDirection = 'asc' | 'desc'
export interface SortLevel { key: string; dir: SortDirection }

export const MAX_SORT_LEVELS = 3

// Parses the list API's `field ASC|DESC, field ASC|DESC` order. Anything malformed is skipped.
export function parseSortLevels(orderBy?: string): SortLevel[] {
  const levels: SortLevel[] = []
  for (const part of (orderBy || '').split(',')) {
    const [key = '', dir = ''] = part.trim().split(/\s+/u)
    const direction = dir.toLowerCase()
    if (!key || (direction !== 'asc' && direction !== 'desc')) continue
    levels.push({ key, dir: direction })
    if (levels.length === MAX_SORT_LEVELS) break
  }
  return levels
}

export function formatSortLevels(levels: readonly SortLevel[]): string {
  return levels.map((level) => `${level.key} ${level.dir.toUpperCase()}`).join(', ')
}

// Direction words follow the field kind: amounts read as numbers, dates as time, everything else as text.
export function sortDirectionOptions(fieldtype?: string): Array<{ value: SortDirection; label: string }> {
  if (['Currency', 'Int', 'Float', 'Percent'].includes(fieldtype || '')) return [{ value: 'asc', label: 'Low to high' }, { value: 'desc', label: 'High to low' }]
  if (['Date', 'Datetime'].includes(fieldtype || '')) return [{ value: 'desc', label: 'Newest first' }, { value: 'asc', label: 'Oldest first' }]
  return [{ value: 'asc', label: 'A to Z' }, { value: 'desc', label: 'Z to A' }]
}

// The header arrow for a column: its direction, plus its level number when the list has several levels.
export function sortIndicator(levels: readonly SortLevel[], key: string): { dir: SortDirection; level: number } | null {
  const index = levels.findIndex((level) => level.key === key)
  if (index < 0) return null
  return { dir: levels[index].dir, level: index + 1 }
}

// Button label: names a single sort by its field, or counts several levels. Direction words stay in the panel.
export function sortButtonLabel(levels: readonly SortLevel[], label: (key: string) => string): string {
  if (levels.length === 0) return 'Sort'
  if (levels.length > 1) return `Sorted by ${levels.length}`
  return `Sort: ${label(levels[0].key)}`
}

// A header press: Enter sorts by this column alone (a repeat flips it); Shift+Enter adds it as a level
// (or flips its level), up to MAX_SORT_LEVELS.
export function nextSortLevels(levels: readonly SortLevel[], key: string, additive: boolean): SortLevel[] {
  const current = levels.find((level) => level.key === key)
  const dir: SortDirection = current ? (current.dir === 'asc' ? 'desc' : 'asc') : 'asc'
  if (!additive) return [{ key, dir }]
  if (current) return levels.map((level) => level.key === key ? { ...level, dir } : level)
  if (levels.length >= MAX_SORT_LEVELS) return [...levels]
  return [...levels, { key, dir }]
}
