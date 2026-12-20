import { createContext, useContext } from 'react'

// What a Field hands to the control it wraps: the id its label points at, the
// ids of its hint and error text, and whether the value is invalid.
export interface FieldContextValue {
  id: string
  describedBy?: string
  invalid: boolean
}

export const FieldContext = createContext<FieldContextValue | null>(null)

export function useFieldContext(): FieldContextValue | null {
  return useContext(FieldContext)
}
