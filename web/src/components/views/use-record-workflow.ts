import { useQuery } from '@tanstack/react-query'
import { fetchWorkflowCapabilities } from '@/lib/api/workflows'
import { workflowFromCapability } from '@/lib/record-workflow'
import type { DocTypeSchema, Workflow } from '@/types/undakit'

/**
 * The record type's workflow: the schema's own when it declares one, else the Engine's v2 capabilities for the table.
 * A table without transitions, or a capability that fails (403, 404 or other), has no workflow and shows no error.
 */
export function useRecordWorkflow(doctype: string, schema: DocTypeSchema | undefined): Workflow | undefined {
  const declared = schema?.workflow
  const capability = useQuery({
    queryKey: ['record-workflow', doctype],
    queryFn: async (): Promise<Workflow | null> => {
      try {
        return workflowFromCapability(await fetchWorkflowCapabilities(doctype)) ?? null
      } catch {
        return null
      }
    },
    enabled: Boolean(doctype) && schema !== undefined && declared === undefined,
    staleTime: 5 * 60_000,
    retry: false,
  })
  return declared ?? capability.data ?? undefined
}
