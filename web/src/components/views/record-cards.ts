/**
 * What a record card shows, from the list's visible columns in chooser order: the first two details as facts,
 * the first currency column as the amount. The title is the title and the status is the badge, so neither is a fact.
 */
export function cardLayout(columns: readonly string[], fieldtypeOf: (column: string) => string | undefined, titleField: string, statusField?: string): { facts: string[]; amount?: string } {
  const amount = columns.find((column) => column !== titleField && fieldtypeOf(column) === 'Currency')
  const facts = columns.filter((column) => column !== titleField && column !== statusField && column !== amount).slice(0, 2)
  return { facts, amount }
}

/** Avatar letters for a card: the first letter of the first two words, or "?" for an empty title. */
export function cardInitials(title: string): string {
  const letters = title.trim().split(/\s+/).filter(Boolean).slice(0, 2).map((word) => word.charAt(0).toUpperCase())
  return letters.join('') || '?'
}
