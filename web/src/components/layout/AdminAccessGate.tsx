import type { ReactNode } from 'react'
import { ShieldAlert } from 'lucide-react'
import { sitePath } from '@/lib/basepath'
import { isAdminOnlyPath, useAdminAccess } from '@/lib/admin-access'
import { EmptyState } from '@/components/ui/empty-state'

/** Renders `children` unless `pathname` is an admin surface the actor cannot use. The Engine already denies the data; this stops the screen from misleading the actor. */
export function AdminAccessGate({ pathname, children }: { pathname: string; children: ReactNode }) {
  const { isLoading, isAdmin } = useAdminAccess()
  if (!isAdminOnlyPath(pathname) || isAdmin) return <>{children}</>
  if (isLoading) return <div role="status" className="p-8 text-sm text-muted-foreground">Checking access…</div>
  // TODO(design-data): "Ask the owner" action needs an owner-contact or access-request API (Engine); not invented here.
  return (
    <div className="flex min-h-64 items-center justify-center p-8">
      <EmptyState
        icon={<ShieldAlert className="size-8" aria-hidden="true" />}
        title="You don't have access to this page"
        text="Ask a workspace administrator if you need it."
      >
        <a href={sitePath('/workspace')} className="inline-flex h-9 items-center rounded-md border px-3 text-sm font-medium hover:bg-muted">Back to home</a>
      </EmptyState>
    </div>
  )
}
