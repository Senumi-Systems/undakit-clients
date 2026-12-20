import { useQuery } from '@tanstack/react-query'
import { usableAccounts, type PaymentAccount } from '@/lib/tender'
import { fetchList } from './resources'

export const PAYMENT_ACCOUNT_DOCTYPE = 'Payment Account'

/** Enabled accounts the customer can pay to. Nothing is requested unless the view offers manual
 * mobile money, so a cash-only register never asks; any failure reads as "no account". */
export function usePaymentAccounts(wanted: boolean, scopeKey: string, register: string): { accounts: PaymentAccount[]; refresh: () => void } {
  const query = useQuery({
    queryKey: ['payment-accounts', scopeKey],
    enabled: wanted,
    staleTime: 30_000,
    retry: false,
    queryFn: async () => (await fetchList(PAYMENT_ACCOUNT_DOCTYPE, { filters: JSON.stringify([['enabled', '=', 1]]), limit: 100 })).data as unknown as PaymentAccount[],
  })
  return { accounts: wanted ? usableAccounts(query.data ?? [], register).sort((a, b) => a.name.localeCompare(b.name)) : [], refresh: () => { void query.refetch() } }
}
