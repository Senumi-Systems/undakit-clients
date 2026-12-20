import type { LineEntryLayout } from '@/generated/engine-v2'

/**
 * Applies the catalog line-entry layout hint: hinted columns (item_map targets,
 * then the quantity field) come first, the rest keep their order. The default
 * focus is the quantity column. Without a usable hint nothing changes.
 */
export function applyLineLayout<T extends { fieldname: string }>(
  columns: T[],
  hint: LineEntryLayout | undefined,
  linesPath: string,
): { columns: T[]; focusColumn: number } {
  if (!hint || hint.lines_path !== linesPath) return { columns, focusColumn: 0 }
  const wanted = [...Object.values(hint.item_map ?? {}), hint.quantity_field]
  const byName = new Map(columns.map((c) => [c.fieldname, c]))
  const head = [...new Set(wanted)].flatMap((n) => (byName.has(n) ? [byName.get(n)!] : []))
  if (head.length === 0) return { columns, focusColumn: 0 }
  const rest = columns.filter((c) => !head.includes(c))
  const ordered = [...head, ...rest]
  const focus = ordered.findIndex((c) => c.fieldname === hint.quantity_field)
  return { columns: ordered, focusColumn: Math.max(focus, 0) }
}
