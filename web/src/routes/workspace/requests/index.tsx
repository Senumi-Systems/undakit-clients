import { useEffect, useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { CheckCircle2, RefreshCw } from 'lucide-react'
import type { InboxView, RequestView, ResponseKind } from '@/generated/engine-v2'
import { isTypingTarget } from '@/components/layout/keyboard-shortcuts'
import { Alert } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { SegmentedControl } from '@/components/ui/segmented'
import { Skeleton } from '@/components/ui/skeleton'
import { ApprovalItem } from '@/components/approvals/ApprovalItem'
import { approvalResult, pendingAssignment, waitingLabel } from '@/components/approvals/approval-model'
import { TaskRequests } from '@/components/approvals/TaskRequests'
import { fetchNavigation, navigationQueryKey } from '@/lib/api/system'
import { fetchRequests, idempotencyKey, respondToRequest } from '@/lib/api/requests'
import { getSitePrefix } from '@/lib/basepath'
import { firstCursorPage, nextCursorPage, previousCursorPage } from '@/lib/cursor-page'
import { cn } from '@/lib/utils'

const views: Array<{ id: InboxView; label: string }> = [
  { id: 'needs_action', label: 'Needs action' },
  { id: 'sent', label: 'Sent' },
  { id: 'waiting', label: 'Waiting' },
  { id: 'completed', label: 'Completed' },
]

// The approve fold: the content fades in 160 ms, then the row collapses in 220 ms.
const FOLD_MS = 380

const wait = (ms: number) => new Promise<void>((resolve) => window.setTimeout(resolve, ms))

const foldMs = () => (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ? 0 : FOLD_MS)

type RequestKind = 'approval' | 'task'

const kinds: Array<{ value: RequestKind; label: string }> = [
  { value: 'approval', label: 'Approvals' },
  { value: 'task', label: 'Tasks' },
]

// The requests page: approvals waiting for this user (default) or the user's tasks.
export default function RequestsPage() {
  const [kind, setKind] = useState<RequestKind>('approval')
  const { data: navigation } = useQuery({ queryKey: navigationQueryKey(), queryFn: fetchNavigation })
  const available = navigation?.supported_capabilities?.includes('requests.inbox.v2') ?? false
  const actor = navigation?.user?.name || 'current-user'

  if (!available) {
    return (
      <div className="undakit-page-frame undakit-page-frame--wide">
        <header className="undakit-page-header"><div><p className="undakit-page-eyebrow">Workspace</p><h1 className="undakit-page-title">Approvals</h1><p className="undakit-page-description">Request actions are not enabled for this tenant.</p></div></header>
        <Card className="border-dashed"><CardContent className="p-6 text-sm text-muted-foreground">This Engine does not advertise the request inbox capability.</CardContent></Card>
      </div>
    )
  }

  return (
    <div className="undakit-page-frame undakit-page-frame--wide flex flex-col gap-4">
      <SegmentedControl label="Request kind" options={kinds} value={kind} onChange={setKind} />
      {kind === 'approval' ? <ApprovalQueue actor={actor} /> : <TaskRequests actor={actor} />}
    </div>
  )
}

// The approvals queue: approval requests waiting for this user, oldest first.
function ApprovalQueue({ actor }: { actor: string }) {
  const [view, setView] = useState<InboxView>('needs_action')
  const [page, setPage] = useState(firstCursorPage)
  const [hidden, setHidden] = useState<Set<string>>(() => new Set())
  const [folding, setFolding] = useState<string | null>(null)
  const [rejectingId, setRejectingId] = useState<string | null>(null)
  const [cursor, setCursor] = useState(0)
  const [focusId, setFocusId] = useState<string | null>(null)
  const [result, setResult] = useState<{ tone: 'success' | 'danger'; text: string } | null>(null)
  const [error, setError] = useState<string | null>(null)
  const queryClient = useQueryClient()
  const query = useQuery({
    queryKey: ['requests', getSitePrefix(), actor, 'approval', view, page.cursor ?? 'first-page'],
    queryFn: () => fetchRequests({ view, kind: 'approval', limit: 25, cursor: page.cursor }),
    staleTime: 10_000,
  })

  const visible = (query.data?.items ?? []).filter((request) => !hidden.has(request.id))
  const isNeedsAction = view === 'needs_action'

  // Moves focus to the Approve button of the row that took the folded row's place.
  useEffect(() => {
    if (!focusId) return
    const button = Array.from(document.querySelectorAll<HTMLButtonElement>('[data-approve-id]')).find((el) => el.dataset.approveId === focusId)
    button?.focus()
  }, [focusId])

  const hideRow = (id: string) => setHidden((prev) => new Set(prev).add(id))
  const showRow = (id: string) => setHidden((prev) => { const next = new Set(prev); next.delete(id); return next })

  const respond = (request: RequestView, response: ResponseKind, comment?: string) => {
    const assignment = pendingAssignment(request, response)
    if (!assignment) return null
    return respondToRequest(request.id, {
      meta: { idempotency_key: idempotencyKey(), expected_revision: request.revision },
      assignment_id: assignment.id,
      response,
      ...(comment !== undefined ? { comment } : {}),
    })
  }

  const afterDecision = (next: RequestView | undefined) => {
    setFocusId(next?.id ?? null)
    void queryClient.invalidateQueries({ queryKey: ['requests'] })
  }

  const approve = async (request: RequestView) => {
    if (folding) return
    const index = visible.findIndex((item) => item.id === request.id)
    const next = visible[index + 1] ?? visible[index - 1]
    const sent = respond(request, 'approve')
    if (!sent) {
      setError('This request is no longer waiting for you. Reload the approvals.')
      return
    }
    setError(null)
    setFolding(request.id)
    const [decision] = await Promise.allSettled([sent, wait(foldMs())])
    setFolding(null)
    if (decision.status === 'fulfilled') {
      hideRow(request.id)
      setResult({ tone: 'success', text: approvalResult('approved', request.title, request.requester) })
      afterDecision(next)
    } else {
      setError(decision.reason instanceof Error ? decision.reason.message : 'The approval was not recorded. Try again.')
    }
  }

  const reject = (request: RequestView, reason: string) => {
    setRejectingId(null)
    const next = visible[visible.findIndex((item) => item.id === request.id) + 1] ?? visible[visible.findIndex((item) => item.id === request.id) - 1]
    const sent = respond(request, 'reject', reason)
    if (!sent) {
      setError('This request is no longer waiting for you. Reload the approvals.')
      return
    }
    setError(null)
    hideRow(request.id)
    afterDecision(next)
    sent.then(
      () => setResult({ tone: 'danger', text: approvalResult('rejected', request.title, request.requester) }),
      (err: unknown) => {
        showRow(request.id)
        setError(err instanceof Error ? err.message : 'The rejection was not recorded. Try again.')
      },
    )
  }

  // Keys from the header: ↑ ↓ or J K move, A approves the row in focus, R rejects it. Not while typing or a dialog is open.
  useEffect(() => {
    if (!isNeedsAction) return
    const onKey = (event: KeyboardEvent) => {
      if (rejectingId || folding || isTypingTarget(event.target) || event.ctrlKey || event.metaKey || event.altKey) return
      const row = visible[cursor]
      if (event.key === 'ArrowDown' || event.key === 'j') {
        event.preventDefault()
        const nextCursor = Math.min(visible.length - 1, cursor + 1)
        setCursor(nextCursor)
        setFocusId(visible[nextCursor]?.id ?? null)
      } else if (event.key === 'ArrowUp' || event.key === 'k') {
        event.preventDefault()
        const nextCursor = Math.max(0, cursor - 1)
        setCursor(nextCursor)
        setFocusId(visible[nextCursor]?.id ?? null)
      } else if (row && (event.key === 'a' || event.key === 'A')) {
        event.preventDefault()
        void approve(row)
      } else if (row && (event.key === 'r' || event.key === 'R')) {
        event.preventDefault()
        setRejectingId(row.id)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
    // approve reads the latest visible rows and folding state; the listener is rebound when they change.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isNeedsAction, rejectingId, folding, visible, cursor])

  const count = visible.length
  const hasMore = Boolean(query.data?.next_cursor)

  return (
    <>
      <header className="flex flex-col gap-1">
        <div className="flex flex-wrap items-baseline gap-2.5">
          <h1 className="m-0 text-xl font-bold text-ws-ink">Approvals</h1>
          <span className="text-sm text-ws-ink-3">{`${waitingLabel(count, hasMore)} waiting`}</span>
        </div>
        <p className="m-0 text-[13px] text-ws-ink-3">Waiting for your decision, oldest first. ↑ ↓ move, A approve, R reject.</p>
      </header>

      <div className="flex flex-wrap gap-2" role="group" aria-label="Approval views">
        {views.map((item) => (
          <Button key={item.id} type="button" aria-pressed={view === item.id} variant={view === item.id ? 'default' : 'outline'} size="sm" onClick={() => { setView(item.id); setPage(firstCursorPage()); setCursor(0) }}>{item.label}</Button>
        ))}
      </div>

      {error && <Alert summary={error} />}
      {result && <p role="status" className={cn('m-0 text-sm font-semibold', result.tone === 'success' ? 'text-ws-success-ink' : 'text-ws-red-ink')}>{result.text}</p>}

      {query.isLoading ? <div className="space-y-2"><Skeleton className="h-20 w-full" /><Skeleton className="h-20 w-full" /></div> : null}
      {query.isError ? (
        <Card className="border-dashed"><CardContent className="p-6">
          <p className="font-medium">We couldn’t load this inbox.</p><p className="mt-1 text-sm text-muted-foreground">{query.error instanceof Error ? query.error.message : 'The request could not be loaded.'}</p>
          <Button variant="outline" size="sm" className="mt-4" onClick={() => { void query.refetch() }}><RefreshCw className="mr-2 h-4 w-4" />Try again</Button>
        </CardContent></Card>
      ) : null}

      {!query.isLoading && !query.isError && count === 0 ? (
        isNeedsAction ? (
          <div className="flex flex-col items-center gap-1.5 rounded-ws-card border border-dashed border-ws-line-2 px-6 py-12 text-center">
            <span className="text-ws-success-ink"><CheckCircle2 aria-hidden="true" className="size-7" /></span>
            <h2 className="m-0 text-[17px] font-bold text-ws-ink">Nothing waiting for you</h2>
            <p className="m-0 text-sm text-ws-ink-2">New requests show here and in the sidebar count.</p>
          </div>
        ) : (
          <Card className="border-dashed"><CardContent className="flex items-center gap-3 p-6 text-sm text-muted-foreground"><CheckCircle2 className="h-5 w-5" />No requests in this view.</CardContent></Card>
        )
      ) : null}

      {isNeedsAction && count > 0 ? (
        <div className="flex flex-col gap-2">
          {visible.map((request) => (
            <ApprovalItem
              key={request.id}
              request={request}
              folding={folding === request.id}
              busy={folding !== null}
              rejecting={rejectingId === request.id}
              onApprove={() => void approve(request)}
              onRejectOpenChange={(open) => setRejectingId(open ? request.id : null)}
              onReject={(reason) => reject(request, reason)}
            />
          ))}
        </div>
      ) : null}

      {!isNeedsAction && count > 0 ? (
        <p className="m-0 text-sm text-muted-foreground">{`${count} ${count === 1 ? 'request' : 'requests'} in this view.`}</p>
      ) : null}

      <nav className="flex items-center justify-between" aria-label="Approval pages">
        <Button variant="outline" size="sm" disabled={query.isFetching || page.previous.length === 0} onClick={() => setPage((current) => previousCursorPage(current))}>Previous page</Button>
        <Button variant="outline" size="sm" disabled={query.isFetching || !query.data?.next_cursor} onClick={() => setPage((current) => nextCursorPage(current, query.data?.next_cursor))}>Next page</Button>
      </nav>
    </>
  )
}
