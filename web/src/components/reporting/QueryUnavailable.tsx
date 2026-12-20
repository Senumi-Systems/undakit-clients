import { Button } from '@/components/views/StudioPrimitives'

/** Inline stand-in for a query that could not run: never the raw Engine failure. */
export function QueryUnavailable({ hasInputs, onRetry }: { hasInputs: boolean; onRetry?: () => void }) {
  return (
    <div role="status" className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-dashed px-4 py-3 text-sm text-muted-foreground">
      <p>{hasInputs ? 'This could not be loaded as it stands. It may need a value in the inputs; fill them in and run it again.' : 'This could not be loaded right now.'}</p>
      {onRetry && <Button type="button" variant="outline" size="sm" onClick={onRetry}>Retry</Button>}
    </div>
  )
}
