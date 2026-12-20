// The list's column choice: what the chooser stores and how a column moves. Pure, so the rules are tested apart from the popover.

export interface ColumnsState {
  hidden: string[]
  order: string[]
}

// The title column stays first, so the first column that can move is the one after it.
export function reorderColumns(columns: string[], from: number, to: number, titleField: string): string[] {
  const floor = columns[0] === titleField ? 1 : 0
  const target = Math.min(Math.max(to, floor), columns.length - 1)
  if (from === target || from < floor || from >= columns.length) return columns
  const order = [...columns]
  const [moved] = order.splice(from, 1)
  order.splice(target, 0, moved)
  return order
}
