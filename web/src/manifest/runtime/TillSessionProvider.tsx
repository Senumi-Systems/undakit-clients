import { useEffect, type ReactNode } from 'react'
import { useBusinessCatalog } from '@/lib/business-catalog-context'
import { api } from '@/lib/api/client'
import { operationOutput } from '@/lib/operation-output'
import { useScopedCart } from '@/lib/cart-store'
import { useOnline } from '@/lib/online'
import { refillBlock, useSaleNumberStore } from '@/lib/till-numbers'
import { findTillOperations } from '@/lib/till-operations'
import { useTillHeld } from '@/lib/till-held'
import { TillSessionContext, type TillSession } from '@/lib/till-session'

/**
 * Gives the register its open till. While online it keeps a block of sale numbers reserved for the till, on mount and
 * whenever a block runs low, and sends queued held sales on mount and whenever the connection returns.
 */
export function TillSessionProvider({ session, children }: { session: TillSession; children: ReactNode }) {
  const online = useOnline()
  const catalog = useBusinessCatalog()
  const { scopeKey } = useScopedCart()
  // Each taken number changes the blocks; a change checks whether the till is running low.
  const blocks = useSaleNumberStore((state) => (scopeKey ? state.slots[scopeKey]?.blocks : undefined))
  const { ownerModuleId, till } = session
  const { sync } = useTillHeld(session)

  useEffect(() => {
    if (!online || !catalog || !scopeKey) return
    const reserve = findTillOperations(catalog, ownerModuleId).reserve
    if (!reserve) return
    const scoped = api.forBusinessScope(catalog.business_scope)
    refillBlock(scopeKey, till, async (name) => {
      const receipt = await scoped.executePublishedOperation(reserve, { till_session: name }, crypto.randomUUID())
      return receipt.status === 'completed' ? String(operationOutput(receipt.output).reference ?? '') : ''
    }).catch(() => {
      // The Engine did not reserve numbers: sales keep the numbers they have and the next pass tries again.
    })
  }, [online, catalog, scopeKey, ownerModuleId, till, blocks])

  useEffect(() => {
    if (online) void sync()
  }, [online, sync])

  return <TillSessionContext.Provider value={session}>{children}</TillSessionContext.Provider>
}
