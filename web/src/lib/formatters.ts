const dateLikeField = /date|time|created|updated|modified|creation/i

export function formatRecordHistoryValue(value: unknown, fieldType: string, currency = 'KES'): string {
  if (value === null || value === undefined || value === '') return '—'
  switch (fieldType) {
    case 'Check':
      return value === true || value === 1 || value === '1' || value === 'true' ? 'Yes' : 'No'
    case 'Currency': {
      const amount = Number(value)
      if (!Number.isFinite(amount)) return String(value)
      try {
        return new Intl.NumberFormat(undefined, { style: 'currency', currency, maximumFractionDigits: 2 }).format(amount)
      } catch {
        return formatDisplayNumber(amount)
      }
    }
    case 'Date':
    case 'Datetime':
      return formatDisplayDate(value, fieldType.toLowerCase()) ?? String(value)
    case 'Int':
    case 'Float':
      return formatDisplayNumber(value)
    case 'Percent':
      return `${formatDisplayNumber(value)}%`
    default: {
      const display = typeof value === 'object' ? JSON.stringify(value) : String(value)
      return display.length > 80 ? `${display.slice(0, 80)}…` : display
    }
  }
}

export function formatDisplayNumber(value: unknown, options?: Intl.NumberFormatOptions): string {
  if (value === null || value === undefined || value === '') return '—'
  const number = typeof value === 'number' ? value : Number(value)
  if (!Number.isFinite(number)) return String(value)
  return new Intl.NumberFormat(undefined, { maximumFractionDigits: 2, ...options }).format(number)
}

export function formatDisplayDate(value: unknown, field = ''): string | null {
  if (value == null || value === '') return null
  const raw = String(value)
  const dateOnly = /^\d{4}-\d{2}-\d{2}$/.test(raw)
  const isoDateTime = /^\d{4}-\d{2}-\d{2}T/.test(raw)
  if (!dateLikeField.test(field) && !dateOnly && !isoDateTime) return null
  const date = new Date(typeof value === 'number' && value < 10_000_000_000 ? value * 1000 : raw)
  if (Number.isNaN(date.getTime())) return null

  return new Intl.DateTimeFormat(undefined, dateOnly || !dateLikeField.test(field)
    ? { day: '2-digit', month: 'short', year: 'numeric' }
    : { day: '2-digit', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' }).format(date)
}

export function formatDisplayDateTime(value: unknown, field = ''): string {
  return formatDisplayDate(value, field) ?? '—'
}

/** Use the same human-readable date treatment for chart dimensions as tables. */
export function formatChartCategory(value: unknown, field = ''): string {
  if (value == null || value === '') return '—'
  return formatDisplayDate(value, field) ?? String(value)
}
