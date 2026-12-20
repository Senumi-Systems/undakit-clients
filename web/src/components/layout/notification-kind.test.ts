import { Bell, Box, Check, ChartColumn, Flag, MessageSquareText, type LucideIcon } from 'lucide-react'
import { describe, expect, it } from 'vitest'
import { notificationKind } from './notification-kind'

describe('notificationKind', () => {
  it.each<[string, LucideIcon, string]>([
    ['mention', MessageSquareText, 'bg-ws-info-tint text-ws-info-ink'],
    ['record.mention', MessageSquareText, 'bg-ws-info-tint text-ws-info-ink'],
    ['approval.approved', Check, 'bg-ws-success-tint text-ws-success-ink'],
    ['task.done', Check, 'bg-ws-success-tint text-ws-success-ink'],
    ['approval.waiting', Flag, 'bg-ws-amber-tint text-ws-amber-ink'],
    ['discount.review', Flag, 'bg-ws-amber-tint text-ws-amber-ink'],
    ['request.created', Flag, 'bg-ws-amber-tint text-ws-amber-ink'],
    ['stock.low', Box, 'bg-ws-red-tint text-ws-red-ink'],
    ['reorder.needed', Box, 'bg-ws-red-tint text-ws-red-ink'],
    ['weekly.summary', ChartColumn, 'bg-ws-slate-tint text-ws-slate'],
    ['report.ready', ChartColumn, 'bg-ws-slate-tint text-ws-slate'],
    ['record.updated', Bell, 'bg-ws-slate-tint text-ws-slate'],
    ['sync.failed', Bell, 'bg-ws-slate-tint text-ws-slate'],
  ])('type %s gives its icon and tint', (type, icon, className) => {
    const kind = notificationKind({ type })
    expect(kind.icon).toBe(icon)
    expect(kind.className).toBe(className)
  })
})
