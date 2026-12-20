import { Bell, Box, Check, Flag, MessageSquareText, ChartColumn, type LucideIcon } from 'lucide-react'

export interface NotificationKind {
  icon: LucideIcon
  /** Tint of the 32px icon circle: background and icon colour. */
  className: string
}

const MENTION: NotificationKind = { icon: MessageSquareText, className: 'bg-ws-info-tint text-ws-info-ink' }
const DONE: NotificationKind = { icon: Check, className: 'bg-ws-success-tint text-ws-success-ink' }
const FLAG: NotificationKind = { icon: Flag, className: 'bg-ws-amber-tint text-ws-amber-ink' }
const STOCK: NotificationKind = { icon: Box, className: 'bg-ws-red-tint text-ws-red-ink' }
const SUMMARY: NotificationKind = { icon: ChartColumn, className: 'bg-ws-slate-tint text-ws-slate' }
const OTHER: NotificationKind = { icon: Bell, className: 'bg-ws-slate-tint text-ws-slate' }

/** Ordered rules over the notification's type: the first one that matches decides its kind. Done comes before approval so "approved" reads as done. */
const KIND_RULES: [matches: RegExp, kind: NotificationKind][] = [
  [/mention/i, MENTION],
  [/approved|done|complete|success/i, DONE],
  [/approv|request|review|waits?/i, FLAG],
  [/stock|inventory|reorder/i, STOCK],
  [/summary|report|digest/i, SUMMARY],
]

/** The icon and tint for a notification, from its type: note for mentions, check for approved or done, flag for approvals, box for stock, chart for summaries. */
export function notificationKind(event: { type: string }): NotificationKind {
  return KIND_RULES.find(([matches]) => matches.test(event.type))?.[1] ?? OTHER
}
