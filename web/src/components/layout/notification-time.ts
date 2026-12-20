const MINUTE = 60_000
const HOUR = 60 * MINUTE
const DAY = 24 * HOUR
const WEEK = 7 * DAY

/** Midnight of the local calendar day that holds `ms`. */
function startOfDay(ms: number): number {
  const date = new Date(ms)
  date.setHours(0, 0, 0, 0)
  return date.getTime()
}

/** "Just now", "5 min ago", "1 hour ago", "Yesterday", "3 days ago"; the calendar date once it is a week old. */
export function formatNotificationTime(value?: string, now: number = Date.now()): string | null {
  if (!value) return null
  const time = new Date(value).getTime()
  if (Number.isNaN(time)) return null
  const age = now - time
  if (age < MINUTE) return 'Just now'
  if (age < HOUR) return `${Math.floor(age / MINUTE)} min ago`
  if (age < DAY) {
    const hours = Math.floor(age / HOUR)
    return hours === 1 ? '1 hour ago' : `${hours} hours ago`
  }
  if (Math.round((startOfDay(now) - startOfDay(time)) / DAY) === 1) return 'Yesterday'
  if (age < WEEK) return `${Math.max(2, Math.floor(age / DAY))} days ago`
  return new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(time))
}
