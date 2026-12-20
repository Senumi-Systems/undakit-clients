import type { ReactNode } from 'react'
import { PageFrame } from '@/components/layout/PageFrame'
import { useInsightsAllowed } from '@/components/layout/insights-access'
import { EmptyState } from '@/components/ui/empty-state'

/** Insights pages render their children only for a role with Insights; any other role gets a plain state and no data calls. */
export function InsightsGate({ children }: Readonly<{ children: ReactNode }>) {
  const allowed = useInsightsAllowed()
  if (allowed) return <>{children}</>
  return (
    <PageFrame>
      <EmptyState title="Insights is not available for your role" text="Your role doesn’t include Insights." />
    </PageFrame>
  )
}
