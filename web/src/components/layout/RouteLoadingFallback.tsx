import { Loader2 } from 'lucide-react'

export function RouteLoadingFallback() {
  return (
    <div className="flex min-h-svh items-center justify-center bg-background px-6">
      <div className="w-full max-w-sm rounded-2xl border bg-card px-6 py-8 text-center shadow-sm">
        <Loader2 className="mx-auto h-8 w-8 animate-spin text-muted-foreground" aria-label="Loading" />
        <p className="mt-3 text-sm font-medium">Opening workspace</p>
        <p className="mt-1 text-sm text-muted-foreground">Loading the page and your navigation.</p>
      </div>
    </div>
  )
}
