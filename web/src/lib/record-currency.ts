import { useQuery } from '@tanstack/react-query'
import { fetchList } from './api/resources'
import { getSitePrefix } from './basepath'
import { useSiteSettings } from './site-settings'

// The site currency is chosen once, in Settings, and is the books' base
// currency. A record that carries its own `currency` (a record name pointing at
// a Currency record) shows its amounts in that currency instead, except the
// "base_" twin fields, which are always in the site currency.

export function recordCurrencyCode(
  field: string,
  record: Record<string, unknown> | undefined,
  codes: ReadonlyMap<string, string>,
  siteCurrency: string,
): string {
  if (field.startsWith('base_')) return siteCurrency
  const chosen = record?.currency
  if (chosen == null || chosen === '') return siteCurrency
  return codes.get(String(chosen)) || siteCurrency
}

function useCurrencyCodeQuery(enabled: boolean) {
  return useQuery({
    queryKey: ['currency-codes', getSitePrefix()],
    queryFn: async () => {
      const result = await fetchList('Currency', { limit: 200, fields: ['name', 'code'] })
      return new Map(result.data.map((row) => [String(row.name), String(row.code || row.name)] as const))
    },
    enabled,
    staleTime: 60_000,
    retry: false,
  })
}

export function useCurrencyCodes(enabled = true) {
  return useCurrencyCodeQuery(enabled).data ?? new Map<string, string>()
}

// useTenantCurrencyDefault is the tenant currency as a form default for a
// Currency link. A link stores a Currency record name, so the default applies
// only when that record exists; otherwise the field stays empty for the base
// currency. pending is true while the Currency list is still loading.
export function useTenantCurrencyDefault(currency: string | null | undefined): { code: string | undefined; pending: boolean } {
  const query = useCurrencyCodeQuery(Boolean(currency))
  if (!currency) return { code: undefined, pending: false }
  return { code: query.data?.has(currency) ? currency : undefined, pending: query.isLoading }
}

export function useRecordCurrency(field: string, record: Record<string, unknown> | undefined): string {
  const settings = useSiteSettings()
  const siteCurrency = settings.data?.currency || 'KES'
  const hasOwn = !field.startsWith('base_') && record?.currency != null && record.currency !== ''
  const codes = useCurrencyCodes(hasOwn)
  return recordCurrencyCode(field, record, codes, siteCurrency)
}
