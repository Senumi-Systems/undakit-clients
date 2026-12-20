import { AgentActivityLog } from '@/components/ai/AgentActivityLog'
import { AutonomySettings } from '@/components/ai/AutonomySettings'
import { useAgentActivity } from '@/components/ai/use-agent-activity'

/** Settings, Assistant: what the assistant may do on its own, and what it has done. Owners only (AdminAccessGate). Two cards side by side when the section is wide enough. */
export default function AdminAssistantPage() {
  const activity = useAgentActivity()
  return (
    <div className="grid gap-4 @min-[880px]/settings:grid-cols-2">
      <AutonomySettings />
      <AgentActivityLog entries={activity.entries} error={activity.error} />
    </div>
  )
}
