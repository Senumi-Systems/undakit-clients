import { useQuery } from '@tanstack/react-query'
import { api } from './api/client'

export interface SiteSettings {
  currency: string
  currency_precision?: number
  /** Notes and coins a till counts for the site currency, largest first. */
  denominations?: { value: string; kind: 'note' | 'coin' }[]
}

export const CURRENCY_OPTIONS = [
  ['KES', 'Kenyan shilling'],
  ['USD', 'US dollar'],
  ['EUR', 'Euro'],
  ['GBP', 'Pound sterling'],
  ['UGX', 'Ugandan shilling'],
  ['TZS', 'Tanzanian shilling'],
  ['RWF', 'Rwandan franc'],
  ['NGN', 'Nigerian naira'],
  ['GHS', 'Ghanaian cedi'],
  ['ZAR', 'South African rand'],
  ['INR', 'Indian rupee'],
  ['CNY', 'Chinese yuan'],
  ['JPY', 'Japanese yen'],
  ['AUD', 'Australian dollar'],
  ['CAD', 'Canadian dollar'],
  ['CHF', 'Swiss franc'],
] as const

/** The Engine sends each denomination value as a JSON number; the till counts in decimal text ("1000", "0.5"). */
export function withTextDenominations(settings: SiteSettings): SiteSettings {
  if (!settings || !Array.isArray(settings.denominations)) return settings
  return { ...settings, denominations: settings.denominations.map((d) => ({ ...d, value: String(d.value) })) }
}

export function fetchSiteSettings(): Promise<SiteSettings> {
  return api.get<SiteSettings>('/api/v1/system/settings').then(withTextDenominations)
}

export function updateSiteSettings(settings: SiteSettings): Promise<SiteSettings> {
  return api.put<SiteSettings>('/api/v1/system/settings', settings).then(withTextDenominations)
}

export function useSiteSettings() {
  return useQuery({
    queryKey: ['site-settings'],
    queryFn: fetchSiteSettings,
    staleTime: 5 * 60_000,
  })
}

/** Field precision wins, then the site's currency precision, then 2. */
export function resolvePrecision(fieldPrecision?: number | null, currencyPrecision?: number | null): number {
  for (const p of [fieldPrecision, currencyPrecision]) {
    if (typeof p === 'number' && Number.isInteger(p) && p >= 0 && p <= 9) return p
  }
  return 2
}

export function formatCurrency(value: unknown, currency = 'KES', precision?: number | null): string {
  const amount = Number(value)
  if (!Number.isFinite(amount)) return '—'
  // Engine decimals are strings; Intl formats them exactly, without a float round-trip.
  const exact = typeof value === 'string' && /^\s*-?\d+(\.\d+)?\s*$/.test(value) ? value.trim() : amount
  return new Intl.NumberFormat(undefined, {
    style: 'currency',
    currency,
    minimumFractionDigits: resolvePrecision(precision),
    maximumFractionDigits: resolvePrecision(precision),
  }).format(exact as number)
}
