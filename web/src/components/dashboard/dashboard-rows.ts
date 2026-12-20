import { Children, type ReactNode } from 'react'

export type DashboardRow = 'metrics' | 'charts' | 'other'

const rowByType: Record<string, DashboardRow> = {
  metric_card: 'metrics',
  comparison_metric: 'metrics',
  chart: 'charts',
  insights_panel: 'charts',
}

/** Which dashboard row a child component type belongs to. Unknown types go below the rows. */
export function dashboardRowFor(type: string | undefined): DashboardRow {
  return (type && rowByType[type]) || 'other'
}

/**
 * Splits rendered dashboard children by their manifest type. `components` is the config list
 * the manifest renderer builds from the same children, in the same order.
 */
export function groupDashboardChildren(children: ReactNode, components: readonly { type?: string }[] = []) {
  const groups: Record<DashboardRow, ReactNode[]> = { metrics: [], charts: [], other: [] }
  Children.toArray(children).forEach((node, index) => {
    groups[dashboardRowFor(components[index]?.type)].push(node)
  })
  return groups
}
