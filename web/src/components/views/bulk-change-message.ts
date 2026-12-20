import { humanizeIdentifier } from '@/components/layout/module-navigation'

/**
 * Feedback for a change made to several records at once. One record names itself
 * ("S-0429 moved to Open"); more use the type label with a plural ("3 bills moved to Open").
 */
export function bulkChangeSummary(count: number, doctype: string, action: string, onlyRecord?: string): string {
  if (count === 1 && onlyRecord) return `${onlyRecord} ${action}`
  const noun = humanizeIdentifier(doctype).toLowerCase()
  return `${count} ${count === 1 ? noun : `${noun}s`} ${action}`
}
