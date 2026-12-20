import { useState } from 'react'
import { useNavigate } from '@tanstack/react-router'
import { toast } from '@/components/ui/toast'
import type { ExploreRecordType, SavedReport } from '@/lib/api/explore'
import type { DashboardDefinition } from '@/lib/api/insights'
import type { Question } from './explore-model'
import { savedQuestionOf, suggestedName } from './explore-reports'
import { PinDialog } from './PinDialog'
import { startDashboard } from './pin-model'

export interface PinDashboardInput {
  /** The dashboards the caller can pin to, once loaded. */
  dashboards: DashboardDefinition[] | undefined
  isAdmin: boolean
  /** The record the question asks about; without one there is nothing to pin. */
  record: ExploreRecordType | undefined
  /** The saved report open in Explore, which names the tile when there is one. */
  report: SavedReport | undefined
  question: Question
  /** False while the report is broken and only its state is shown. */
  shown: boolean
}

/**
 * The pin action of an Explore result: whether it shows, the dialog while it is open, and the dashboard the pin
 * opens afterwards. Only the administrator pins, and only a result on screen.
 */
export function usePinDashboard({ dashboards = [], isAdmin, record, report, question, shown }: PinDashboardInput) {
  const navigate = useNavigate()
  const [open, setOpen] = useState(false)
  const pinnable = isAdmin && record !== undefined && shown && dashboards.length > 0
  const start = startDashboard(dashboards)
  const host = open && record && pinnable && start ? (
    <PinDialog
      dashboards={dashboards}
      initialDashboard={start.name}
      initialLabel={report?.name ?? suggestedName(question, record)}
      question={savedQuestionOf(question)}
      onClose={() => { setOpen(false) }}
      onPinned={(dashboard) => {
        setOpen(false)
        toast.show({ message: `Pinned to ${dashboard.label}. The card keeps itself up to date.` })
        void navigate({ to: '/workspace/insights/$name', params: { name: dashboard.name } })
      }}
    />
  ) : null
  return { onPin: pinnable ? () => { setOpen(true) } : undefined, host }
}
