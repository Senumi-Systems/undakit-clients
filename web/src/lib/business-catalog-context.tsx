import { createContext, useContext } from 'react'
import type { ApplicationCatalog } from '@/generated/engine-v2'

export const BusinessCatalogContext = createContext<ApplicationCatalog | null>(null)

export function useBusinessCatalog(): ApplicationCatalog | null {
  return useContext(BusinessCatalogContext)
}
