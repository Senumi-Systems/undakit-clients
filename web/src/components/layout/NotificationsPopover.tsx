import { EmptyState } from '@/components/ui/empty-state'
import { Popover } from '@/components/ui/popover'
import { useState, type ButtonHTMLAttributes, type ReactNode } from 'react'
import { Link } from '@tanstack/react-router'
import { Bell } from 'lucide-react'
import type { RealtimeEvent } from '@/lib/realtime'
import { cn } from '@/lib/utils'
import { notificationKind } from './notification-kind'
import { formatNotificationTime } from './notification-time'
import { formatRealtimeNotificationTitle } from './root-layout-helpers'
import { IconButton } from '@/components/ui/icon-button'
import { useTopMenuOpen, type TopBarPlacement } from './top-menu-open'
// TODO(design-data): the "Mentions" tab needs mention notifications (#188)
// TODO(design-data): a notification settings page; the footer links to Settings until #188 adds one

interface NotificationsMenuProps {
  placement: TopBarPlacement
  notifications: RealtimeEvent[]
  unreadCount: number
  /** Marks one item read by reference; the item is an entry of `notifications`. */
  onMarkAllRead: () => void
  onMarkRead: (item: RealtimeEvent) => void
  /** Opens an in-app href with the router. External links are plain anchors and do not use it. */
  onOpenHref?: (href: string) => void
}

type Filter = 'all' | 'unread' | 'mentions'

/** The bell. Popover adds aria-expanded, aria-haspopup and aria-controls; the label carries the unread count. */
export function NotificationTrigger({ unreadCount, ...props }: { unreadCount: number } & Partial<ButtonHTMLAttributes<HTMLButtonElement>>) {
  return (
    <IconButton
      label={unreadCount ? `Notifications, ${unreadCount} unread` : 'Notifications'}
      icon={<Bell />}
      badge={unreadCount > 0}
      data-notifications-trigger
      {...props}
    />
  )
}

function NotificationTab({ selected, onClick, children }: { selected: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      role="tab"
      aria-selected={selected}
      onClick={onClick}
      className={cn(
        'min-h-[30px] px-2.5 rounded-full text-[13px] font-semibold',
        selected ? 'bg-ws-ink text-ws-paper' : 'text-ws-ink-2 hover:bg-ws-surface-2',
      )}
    >
      {children}
    </button>
  )
}

const isExternalHref = (href: string) => /^([a-z][a-z\d+.-]*:|\/\/)/i.test(href)

function visibleNotifications(notifications: RealtimeEvent[], filter: Filter): RealtimeEvent[] {
  if (filter === 'unread') return notifications.filter((item) => item.read !== true)
  if (filter === 'mentions') return notifications.filter((item) => /mention/i.test(item.type))
  return notifications
}

/** The bell and its panel, one per top bar. The panel is a library Popover: it docks above the tab bar on phones and stays inside the viewport elsewhere. */
export function NotificationsMenu({ placement, notifications, unreadCount, onMarkAllRead, onMarkRead, onOpenHref }: NotificationsMenuProps) {
  const [open, setOpen] = useTopMenuOpen('notifications', placement)
  const [filter, setFilter] = useState<Filter>('all')
  const visible = visibleNotifications(notifications, filter)
  const emptyTitle = filter === 'unread' ? 'You’re all caught up' : 'Nothing here yet'

  return (
    <Popover
      open={open}
      onOpenChange={setOpen}
      kind="panel"
      label="Notifications"
      width={380}
      className="h-[min(560px,calc(100dvh-4rem))] overflow-hidden max-tablet:h-[78dvh]"
      contentClassName="min-h-0 flex-1 overflow-y-auto overscroll-contain"
      trigger={<NotificationTrigger unreadCount={unreadCount} onClick={() => setOpen(!open)} />}
      titleAction={unreadCount > 0 ? (
        <button type="button" onClick={onMarkAllRead} className="min-h-9 px-3 rounded-lg text-[13px] font-semibold text-ws-ink hover:bg-ws-surface-2">
          Mark all as read
        </button>
      ) : null}
      footer={(
        <p className="px-1 pt-2 text-xs text-ws-ink-3 border-t border-ws-line">
          Kept for 30 days. Choose what also goes to WhatsApp or email in <Link to="/workspace/settings" className="text-ws-ink underline">Settings, Notifications</Link>.
        </p>
      )}
    >
      <div role="tablist" aria-label="Show" className="flex gap-1 px-1 pb-2 border-b border-ws-line">
        <NotificationTab selected={filter === 'all'} onClick={() => setFilter('all')}>All</NotificationTab>
        <NotificationTab selected={filter === 'unread'} onClick={() => setFilter('unread')}>{`Unread ${unreadCount}`}</NotificationTab>
        <NotificationTab selected={filter === 'mentions'} onClick={() => setFilter('mentions')}>Mentions</NotificationTab>
      </div>

      {visible.length === 0 ? (
        <EmptyState framed={false} icon={<Bell className="h-5 w-5" />} title={emptyTitle} text="Approvals and record changes show here." />
      ) : (
        <div className="flex flex-col">
          {visible.map((item, index) => {
            const unread = item.read !== true
            const occurredAt = formatNotificationTime(item.occurred_at)
            const meta = [item.message?.trim(), occurredAt].filter(Boolean).join('. ')
            const kind = notificationKind(item)
            const KindIcon = kind.icon
            const href = item.action?.href
            const rowClass = cn('flex gap-3 w-full px-3 py-2.5 rounded-lg text-left hover:bg-ws-surface-2', unread && 'bg-ws-sel')
            const body = (
              <>
                <span className={cn('grid size-8 shrink-0 place-items-center rounded-full', kind.className)} aria-hidden="true">
                  <KindIcon className="h-4 w-4" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className={cn('block truncate text-sm', unread ? 'font-bold' : 'font-medium')}>{formatRealtimeNotificationTitle(item)}</span>
                  {meta && <span className="mt-0.5 block truncate text-xs text-ws-ink-3">{meta}</span>}
                </span>
                {unread && <span role="img" aria-label="Unread" className="mt-1.5 size-2 shrink-0 rounded-full bg-ws-accent" />}
              </>
            )
            const key = `${item.id ?? item.type}-${item.occurred_at ?? index}-${item.doc_name ?? index}`
            if (href && isExternalHref(href)) {
              return <a key={key} href={href} onClick={() => onMarkRead(item)} className={rowClass}>{body}</a>
            }
            return (
              <button
                key={key}
                type="button"
                onClick={() => {
                  onMarkRead(item)
                  if (href) onOpenHref?.(href)
                }}
                className={rowClass}
              >
                {body}
              </button>
            )
          })}
        </div>
      )}
    </Popover>
  )
}
