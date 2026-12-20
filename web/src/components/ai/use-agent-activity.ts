import { useMemo } from 'react'
import { useQuery } from '@tanstack/react-query'
import { UndakitApiError } from '@/lib/api/client'
import { listAIRuns } from '@/lib/api/ai-chat'
import { fetchUserDirectoryByNames } from '@/lib/api/system'
import type { AgentActivityEntry } from './AgentActivityLog'
import { runToActivityEntry } from './agent-activity-model'

/**
 * The signed-in person's recent assistant runs as activity rows. `entries` is
 * undefined while loading and null when the Engine has no run list (404).
 */
export function useAgentActivity(): { entries: AgentActivityEntry[] | null | undefined; error: string | null } {
  const runs = useQuery({
    queryKey: ['ai-runs'],
    queryFn: async () => {
      try {
        return await listAIRuns({ limit: 50 })
      } catch (reason) {
        if (reason instanceof UndakitApiError && reason.status === 404) return null
        throw reason
      }
    },
  })
  // Approvers are user ids; the directory gives their names. Until it answers, rows show the ids.
  const approverIds = useMemo(() => [...new Set((runs.data?.runs ?? []).flatMap((run) => run.approved_by))].sort((a, b) => a.localeCompare(b)), [runs.data])
  const directory = useQuery({
    queryKey: ['user-directory', 'names', approverIds],
    queryFn: () => fetchUserDirectoryByNames(approverIds),
    enabled: approverIds.length > 0,
    staleTime: 5 * 60_000,
  })
  const entries = useMemo(() => {
    if (runs.data === undefined) return undefined
    if (runs.data === null) return null
    const now = new Date()
    const names = new Map((directory.data ?? []).map((user) => [user.name, user.full_name || user.email || user.name]))
    return runs.data.runs.map((run) => runToActivityEntry(run, now, names))
  }, [runs.data, directory.data])
  return { entries, error: runs.isError ? (runs.error as Error).message : null }
}
