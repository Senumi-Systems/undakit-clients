import { SkeletonRows } from '@/components/ui/skeleton'
import type { ViewComponentProps } from './registry'
import { Button, Badge } from './StudioPrimitives'
import { CheckCircle, XCircle } from 'lucide-react'
import { statusTone } from '@/lib/status-tone'

/**
 * ApprovalQueue shows a list of pending items with approve/reject actions.
 * Items are filtered by the configured status binding.
 */
export default function ApprovalQueue(props: ViewComponentProps) {
  const { data, isLoading, config, onAction } = props

  if (isLoading) {
    return <SkeletonRows label="approvals" rows={3} columns={3} />
  }

  const titleField = config.bindings?.title || 'name'
  const records = data?.data || []

  return (
    <div className="uk-card uk-card-default uk-card-body undakit-report-card">
      {records.length === 0 ? (
        <div className="uk-placeholder uk-text-center uk-text-small">
          No pending approvals
        </div>
      ) : (
        records.map((item: any) => (
          <div
            key={item.name}
            className="uk-flex uk-flex-middle uk-flex-between uk-padding-small uk-border-bottom"
          >
            <div className="min-w-0 flex-1">
              <p className="text-sm font-medium truncate">{item[titleField] || item.name}</p>
              <p className="text-xs text-muted-foreground">{item.name}</p>
            </div>
            <div className="flex items-center gap-2 ml-4">
              <Badge tone={statusTone(item.status, { docStatus: item.doc_status })} className="text-xs">{item.status || 'Pending'}</Badge>
              <Button
                size="sm"
                variant="outline"
                className="text-green-600"
                onClick={() => onAction('approve', { name: item.name, action: 'Approve', row: item })}
              >
                <CheckCircle className="h-4 w-4 mr-1" />
                Approve
              </Button>
              <Button
                size="sm"
                variant="outline"
                className="text-red-600"
                onClick={() => onAction('reject', { name: item.name, action: 'Reject', row: item })}
              >
                <XCircle className="h-4 w-4 mr-1" />
                Reject
              </Button>
            </div>
          </div>
        ))
      )}
    </div>
  )
}
