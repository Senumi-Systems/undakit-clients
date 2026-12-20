import { useRef, useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import type { ApplicationCatalog } from '@/generated/engine-v2'
import { Button } from '@/components/ui/button'
import { Field } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { Kbd } from '@/components/ui/kbd'
import { MoneyInput } from '@/components/ui/money-input'
import { SegmentedControl } from '@/components/ui/segmented'
import { toast } from '@/components/ui/toast'
import { api } from '@/lib/api/client'
import { useAuthStore } from '@/lib/auth-store'
import { decimalValue, exactDecimalText } from '@/lib/decimal-input'
import { formatCurrency, resolvePrecision, useSiteSettings } from '@/lib/site-settings'
import { DrawerCount } from './DrawerCount'
import { countLines, decimalDifference, drawerTotal, type DrawerCounts } from './drawer-count'
import { openingBody } from './open-till'
import { optionInput, optionLabel, resultRows, type SessionGatePlan } from './session-gate'

type Row = Record<string, unknown>
type Mode = 'total' | 'count'

/** Open till as drawn: the float typed as a total, or counted by note and coin. Nothing opens without a session row. */
export function OpenTill({ plan, catalog, options, onOpened }: { plan: SessionGatePlan; catalog: ApplicationCatalog; options: Row[]; onOpened: () => Promise<unknown> }) {
  const { data: settings } = useSiteSettings()
  const currency = settings?.currency || 'KES'
  const precision = resolvePrecision(undefined, settings?.currency_precision)
  const denominations = settings?.denominations ?? []
  const money = (value: string) => formatCurrency(value, currency, precision)
  const user = useAuthStore((state) => state.user)
  const [picked, setPicked] = useState<Row | null>(null)
  const [mode, setMode] = useState<Mode>('total')
  const [entry, setEntry] = useState('')
  const [counts, setCounts] = useState<DrawerCounts>({})
  const [note, setNote] = useState('')
  const [noteTried, setNoteTried] = useState(false)
  const [now] = useState(() => new Date())
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const queryClient = useQueryClient()
  // One idempotency key per attempt: retries of the same input reuse it; a changed input or a success starts a new one.
  const attempt = useRef<{ input: string; key: string } | null>(null)
  const inFlight = useRef(false)
  const choice = picked ?? (options.length === 1 ? options[0] : null)
  const input = choice ? optionInput(choice, plan.chosen) : null
  const counting = mode === 'count' && denominations.length > 0
  const total = counting ? drawerTotal(denominations, counts) : decimalValue(entry) ?? '0'

  // Last close on this register. The figure is left_in_drawer only; without it the left figure and the difference are hidden.
  const lastClose = catalog.published_queries.find((query) => query.owner_module_id === plan.query?.owner_module_id && query.name === 'last_close')
  const last = useQuery({
    queryKey: ['last-close', input?.register],
    enabled: !!lastClose && typeof input?.register === 'string',
    queryFn: async () => resultRows(await api.forBusinessScope(catalog.business_scope).executePublishedQuery(lastClose!, { register: input!.register }, undefined, 1))[0] ?? null,
  })
  const lastRow = last.data ?? null
  const left = lastRow ? exactDecimalText(lastRow.left_in_drawer) : null
  // Nothing counted yet is not a difference: the alert waits for an amount.
  const entered = counting ? Object.values(counts).some((count) => count > 0) : decimalValue(entry) !== null
  const difference = left === null || !entered ? null : decimalDifference(total, left)
  const differs = !!difference && difference.sign !== 0
  const acceptsNote = plan.openInputs.includes('opening_note')
  const noteMissing = differs && acceptsNote && !note.trim()

  if (plan.chosen.length > 0 && options.length === 0) return <p role="alert" className="mx-auto mt-6 max-w-[560px] text-sm font-semibold text-ws-red">No registers are set up for you yet.</p>

  const open = async () => {
    if (noteMissing) return setNoteTried(true)
    if (!input || !plan.operation || !plan.amountField) return setError('This register cannot be opened.')
    if (inFlight.current) return
    const body = openingBody({
      input,
      amountField: plan.amountField,
      amountType: plan.amountType,
      total,
      counts: counting && plan.openInputs.includes('opening_counts') ? countLines(denominations, counts) : undefined,
      note: acceptsNote ? note.trim() || undefined : undefined,
    })
    const signature = JSON.stringify(body)
    if (attempt.current?.input !== signature) attempt.current = { input: signature, key: crypto.randomUUID() }
    inFlight.current = true
    setBusy(true)
    setError('')
    try {
      const receipt = await api.forBusinessScope(catalog.business_scope).executePublishedOperation(plan.operation, body, attempt.current.key)
      // The Engine's refusal (for example "Counted notes and coins don't add up to the total.") is shown as it is.
      if ('error' in receipt) return setError(receipt.error?.message || 'The till could not be opened.')
      attempt.current = null
      toast.show({ message: `Till open with a ${money(total)} float. Start selling.`, durationMs: 3000 })
      await queryClient.invalidateQueries({ queryKey: ['session-gate'] })
      await onOpened()
    } catch (openError) {
      setError(openError instanceof Error ? openError.message : 'The till could not be opened.')
    } finally {
      inFlight.current = false
      setBusy(false)
    }
  }

  const cashier = user?.full_name || user?.name
  const counter = choice ? optionLabel(choice, plan.chosen) : ''
  const clock = now.toLocaleString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })
  const closedAt = lastRow && typeof lastRow.closed_at === 'string' ? new Date(lastRow.closed_at.replace(' ', 'T')) : null
  const closedValid = closedAt && !Number.isNaN(closedAt.getTime()) ? closedAt : null
  const yesterday = closedValid ? new Date(now.getTime() - 86_400_000).toDateString() === closedValid.toDateString() : false
  const closedWhen = closedValid
    ? yesterday ? ` last night at ${closedValid.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}` : ` on ${closedValid.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}`
    : ''

  return (
    <section aria-labelledby="open-till-title" className="mx-auto w-full max-w-[560px] space-y-4">
      <div className="space-y-1">
        <h1 id="open-till-title" className="text-xl font-semibold tracking-[-0.01em]">Open the till</h1>
        <p className="text-sm text-ws-ink-2">
          {[counter, cashier, clock].filter(Boolean).join(' · ')}
          {options.length > 1 && choice && <button type="button" className="ml-2 min-h-11 underline" onClick={() => setPicked(null)}>Change</button>}
        </p>
      </div>
      {!choice && (
        <div className="space-y-2">
          <p className="text-sm text-ws-ink-2">Choose a register</p>
          <div role="group" aria-label="Registers" className="grid gap-2 sm:grid-cols-2">
            {options.map((option) => (
              <Button key={String(option.name)} variant="outline" className="min-h-11" onClick={() => setPicked(option)}>{optionLabel(option, plan.chosen)}</Button>
            ))}
          </div>
        </div>
      )}
      {choice && (
        <>
        {lastRow && left !== null && (
          <div className="flex gap-2.5 rounded-xl bg-ws-info-tint px-3.5 py-3 text-sm text-ws-info-ink">
            <p>The last cashier closed this counter{closedWhen} and left <strong>{money(left)}</strong> in the drawer. Count what’s there now.</p>
          </div>
        )}
        <section className="space-y-3 rounded-[14px] border border-ws-line bg-ws-paper p-4" aria-labelledby="open-float-title">
          <h2 id="open-float-title" className="text-base font-semibold">Opening float</h2>
          {denominations.length > 0 && (
            <SegmentedControl
              label="How to enter the float"
              fullWidth
              options={[{ value: 'total', label: 'Type the total' }, { value: 'count', label: 'Count notes and coins' }]}
              value={mode}
              onChange={(value) => setMode(value === 'count' ? 'count' : 'total')}
            />
          )}
          {counting ? (
            <DrawerCount label="Opening float by note and coin" idPrefix="open-count" denominations={denominations} quantities={counts} onChange={setCounts} total={total} currency={currency} precision={precision} />
          ) : (
            <Field id="till-float" label="Cash in the drawer">
              <MoneyInput
                id="till-float"
                kind="money"
                value={entry}
                onValueChange={(value) => setEntry(value ?? '')}
                currency={currency}
                precision={precision}
                prefixPlacement="inside"
                onKeyDown={(event) => { if (event.key === 'Enter') { event.preventDefault(); void open() } }}
              />
            </Field>
          )}
        </section>
        <p className="text-[13px] text-ws-ink-3">Only cash. M-Pesa needs no float.</p>
        {differs && difference && (
          <div role="alert" className="flex flex-col gap-2 rounded-xl bg-ws-amber-tint p-3.5 text-sm text-ws-amber-ink">
            <strong>That’s {money(difference.amount)} {difference.sign < 0 ? 'less' : 'more'} than the last till left. Recount, or say why.</strong>
            {acceptsNote && (
              <Field id="till-open-note" label="Note for the owner (needed)" error={noteTried && noteMissing ? 'Add a note, or recount until it matches.' : undefined}>
                <Input id="till-open-note" value={note} onChange={(event) => setNote(event.target.value)} placeholder="For example: took 200 for change from the shop next door" />
              </Field>
            )}
          </div>
        )}
        {error && <p role="alert" className="text-sm font-semibold text-ws-red">{error}</p>}
        <Button block className="h-[52px] min-h-[52px] text-[17px]" disabled={busy} aria-keyshortcuts="Enter" onClick={() => void open()}>
          Open till and start selling <Kbd keys="Enter" />
        </Button>
        </>
      )}
      <Link to="/workspace" className="inline-flex min-h-11 items-center self-center text-sm font-semibold text-ws-ink-2">Not now, back to Sales</Link>
    </section>
  )
}
