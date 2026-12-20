import { createContext, useContext } from 'react'

/** The open till: its session name, its register and location, and the owner module its operations are published under. */
export interface TillSession {
  ownerModuleId: string
  till: string
  register: string
  location: string
}

export const TillSessionContext = createContext<TillSession | null>(null)

/** The open till the register runs on, or null outside an open till. */
export function useTillSession(): TillSession | null {
  return useContext(TillSessionContext)
}
