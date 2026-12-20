/** Table dates: "14 Nov", the year only when it is not the current one, and a time for Datetime fields. */
export function formatTableDate(value: unknown, fieldtype: string, now = new Date()): string {
  const raw = String(value ?? '')
  if (raw === '') return '—'
  const dateOnly = /^\d{4}-\d{2}-\d{2}$/.test(raw)
  const date = new Date(dateOnly ? `${raw}T00:00:00Z` : raw)
  if (Number.isNaN(date.getTime())) return raw
  // Date-only values are calendar days, so they are read in UTC like the value that was stored.
  const yearOf = (day: Date) => (dateOnly ? day.getUTCFullYear() : day.getFullYear())
  const timeZone = dateOnly ? 'UTC' : undefined
  const day = new Intl.DateTimeFormat('en-GB', {
    day: 'numeric',
    month: 'short',
    year: yearOf(date) === yearOf(now) ? undefined : 'numeric',
    timeZone,
  }).format(date)
  if (fieldtype !== 'Datetime') return day
  const time = new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit', hour12: false, timeZone }).format(date)
  return `${day} ${time}`
}
