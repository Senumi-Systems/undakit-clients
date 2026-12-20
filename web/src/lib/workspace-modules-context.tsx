import { createContext, useContext } from 'react'
import type { ModuleGroup } from '@/types/api'

// Navigation modules after the actor-scoped catalog filter; null until resolved.
export const WorkspaceModulesContext = createContext<ModuleGroup[] | null>(null)

export function useWorkspaceModules(): ModuleGroup[] | null {
  return useContext(WorkspaceModulesContext)
}
