import { useMemo, useState, type ReactNode } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Loader2 } from 'lucide-react'
import type { ApplicationCatalog, ApplicationCatalogQuery } from '@/generated/engine-v2'
import type { PageManifest, PageResource } from '@/manifest/schema/page'
import { api } from '@/lib/api/client'
import { useAuthStore } from '@/lib/auth-store'
import { useBusinessCatalog } from '@/lib/business-catalog-context'
import { formatCurrency, resolvePrecision, useSiteSettings } from '@/lib/site-settings'
import { cn } from '@/lib/utils'
import { CloseTill } from './CloseTill'
import { OpenTill } from './OpenTill'
import { ReturnFlow } from './ReturnFlow'
import { TillMenu } from './TillMenu'
import { TillScreen } from './RegisterLayout'
import { CashMovement } from './CashMovement'
import { returnPlan } from './returns'
import { TillSessionProvider } from './TillSessionProvider'
import { optionLabel, resultRows, sessionGatePlan, type SessionGatePlan } from './session-gate'

type Row = Record<string, unknown>
const text = (value: unknown) => (typeof value === 'string' ? value : '')
const card = 'mx-auto mt-6 w-full max-w-md space-y-4 rounded-xl border bg-background p-4 text-center [&_button]:min-h-12 [&_button]:min-w-12'
const outline = 'rounded-lg border px-4 text-base font-medium hover:bg-muted'

function useRows(catalog: ApplicationCatalog | null, view: string, resource: PageResource | undefined, query: ApplicationCatalogQuery | undefined) {
  return useQuery({
    queryKey: ['session-gate', view, resource?.id],
    enabled: !!catalog && !!resource && !!query,
    queryFn: async () => resultRows(await api.forBusinessScope(catalog!.business_scope).executePublishedQuery(query!, resource!.params.input ?? {}, undefined, query!.page_limit)),
  })
}

const Notice = ({ message, onRetry }: { message: string; onRetry?: () => void }) => (
  <div className={card} role="alert">
    <p className="text-base font-medium">{message}</p>
    {onRetry && <button type="button" className={outline} onClick={onRetry}>Try again</button>}
  </div>
)
const Checking = () => (
  <div className={cn(card, 'flex items-center justify-center gap-2')} role="status"><Loader2 className="h-5 w-5 animate-spin" />Checking your till…</div>
)

/** Gates a register view on its context resource: no row shows "Open till", a row renders the register with a status chip. */
/** `actions` carries register header actions that need the open session, such as Return. */
export function SessionGate({ manifest, children }: { manifest: PageManifest; children: (chip: ReactNode, actions?: ReactNode, shift?: ReactNode) => ReactNode }) {
  const catalog = useBusinessCatalog()
  const plan = useMemo(() => sessionGatePlan(manifest, catalog), [manifest, catalog])
  const view = manifest.metadata.name
  const session = useRows(catalog, view, plan?.session, plan?.query)
  const [closing, setClosing] = useState<Row | null>(null)
  const [refundOpen, setRefundOpen] = useState(false)
  const [cashOpen, setCashOpen] = useState(false)
  const user = useAuthStore((state) => state.user)
  const { data: settings } = useSiteSettings()
  const optionsQuery = plan?.options && catalog?.published_queries.find((query) => query.owner_module_id === plan.options?.params.owner_module_id && query.name === plan.options?.params.query_name)
  const options = useRows(catalog, view, plan?.options, optionsQuery || undefined)
  if (!plan) return children(null)
  if (closing && catalog && plan.query) {
    const since = shiftSince(closing)
    const counter = options.data?.find((candidate) => plan.chosen.some((field) => closing[field] != null && closing[field] === candidate.name))
    return (
      <TillScreen status={since ? <ShiftChip>{`Shift since ${since}`}</ShiftChip> : undefined}>
        <CloseTill catalog={catalog} query={plan.query} row={closing} counter={counter && optionLabel(counter, plan.chosen)} onExit={() => setClosing(null)} />
      </TillScreen>
    )
  }
  if (!catalog || (plan.query && session.isLoading)) return <Checking />
  if (session.isError) return <Notice message="We could not check your till." onRetry={() => void session.refetch()} />
  const row = session.data?.[0]
  // Refetch first so the expected cash shown on the count screen is current.
  const startClosing = async () => setClosing((await session.refetch()).data?.[0] ?? row ?? null)
  if (row) {
    const counter = options.data?.find((candidate) => plan.chosen.some((field) => row[field] != null && row[field] === candidate.name))
    const since = shiftSince(row)
    const float = row.opening_float == null ? undefined : `float ${formatCurrency(row.opening_float, settings?.currency || 'KES', resolvePrecision(undefined, settings?.currency_precision))}`
    const refundable = !!plan.query && !!returnPlan(manifest, catalog)
    const menu = (
      <TillMenu
        since={since}
        cashier={user?.full_name || user?.name}
        counter={counter && optionLabel(counter, plan.chosen)}
        float={float}
        onCashInOut={plan.query ? () => setCashOpen(true) : undefined}
        onRefund={refundable ? () => setRefundOpen(true) : undefined}
        onCloseTill={() => void startClosing()}
      />
    )
    const content = children(
      <SessionChip plan={plan} row={row} options={options.data ?? []} />,
      menu,
      cashOpen && plan.query ? <CashMovement catalog={catalog} session={plan.query} onDone={() => setCashOpen(false)} />
        : refundOpen && plan.query ? <ReturnFlow catalog={catalog} manifest={manifest} row={row} onDone={() => setRefundOpen(false)} />
        : undefined,
    )
    if (!plan.query) return content
    const tillSession = { ownerModuleId: plan.query.owner_module_id, till: text(row.name), register: text(row.register), location: text(row.location) }
    return <TillSessionProvider session={tillSession}>{content}</TillSessionProvider>
  }
  if (plan.problem) return <Notice message={plan.problem} />
  if (options.isLoading) return <Checking />
  if (options.isError) return <Notice message="We could not load your registers." onRetry={() => void options.refetch()} />
  return (
    <TillScreen status={<ShiftChip>Till closed</ShiftChip>}>
      <OpenTill plan={plan} catalog={catalog} options={options.data ?? []} onOpened={() => session.refetch()} />
    </TillScreen>
  )
}

/** The shift's start as HH:MM, 24-hour, as the till boards draw it. Empty when the row has no valid creation time. */
function shiftSince(row: Row): string {
  const created = typeof row.creation === 'string' ? new Date(row.creation.replace(' ', 'T')) : null
  return created && !Number.isNaN(created.getTime()) ? created.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }) : ''
}

/** The header's shift chip: 26 px, pill, surface-2, 12 px/600. Hidden on phones by the header's status region. */
function ShiftChip({ children }: { children: ReactNode }) {
  return <span className="inline-flex h-[26px] shrink-0 items-center rounded-full bg-ws-surface-2 px-2.5 text-xs font-semibold text-ws-ink-2">{children}</span>
}

/**
 * The header's status line, as the WS-Till board draws it: "Counter · cashier" beside the shift chip.
 * The line is plain text. Close till lives in the ⋯ menu, so the old popover is gone.
 */
function SessionChip({ plan, row, options }: { plan: SessionGatePlan; row: Row; options: Row[] }) {
  const user = useAuthStore((state) => state.user)
  const option = options.find((candidate) => plan.chosen.some((field) => row[field] != null && row[field] === candidate.name))
  const counter = option && optionLabel(option, plan.chosen)
  const cashier = user?.full_name || user?.name
  const line = [counter, cashier].filter(Boolean).join(' · ')
  const since = shiftSince(row)
  return (
    <>
      {line && <span className="truncate">{line}</span>}
      {since && <ShiftChip>{`Shift since ${since}`}</ShiftChip>}
    </>
  )
}
