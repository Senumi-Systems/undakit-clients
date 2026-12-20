import { useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useNavigate } from '@tanstack/react-router'
import { format } from 'date-fns'
import { DrillPanel } from '@/components/drill/DrillPanel'
import type { DrillTarget } from '@/components/drill/drill-model'
import { PinDialog } from '@/components/explore/PinDialog'
import { ReportDialog } from '@/components/explore/ReportDialog'
import type { ReportDraft } from '@/components/explore/explore-reports'
import { insightsSearchOf } from '@/components/explore/explore-reports'
import { startDashboard } from '@/components/explore/pin-model'
import { Badge, Button, Card, CardDescription, CardTitle } from '@/components/ui/primitives'
import { Cluster, Stack } from '@/components/ui/stack'
import { toast } from '@/components/ui/toast'
import { UndakitApiError } from '@/lib/api/client'
import { useInsightsAllowed } from '@/components/layout/insights-access'
import { useAskAssistantStore } from '@/lib/ask-assistant-store'
import { createSavedReport, type ReportVisibility } from '@/lib/api/explore'
import { fetchDashboards } from '@/lib/api/insights'
import type { AnswerAction, AnswerCard as AnswerCardData } from '@/lib/api/ai-chat'
import { buildingLineOf, cardActions, canShareReport, changeTone, drillTargetOf, previousLabelOf, recordTitleOf, savedQuestionOf, sparkBars, verifiedBadge } from './answer-card-model'

/** The change line: blue for up (the design's "ok" ink), red for down, ink-2 when there is no arrow. */
const TONE_CLASS = { up: 'text-ws-info-ink', down: 'text-ws-red-ink', none: 'text-ws-ink-2' } as const
/** The action buttons of a card: 36 px, 13 px text, 44 px on touch. */
const ACTION_CLASS = 'h-9 min-h-9 px-3 text-[13px] touch:h-11 touch:min-h-11'

/** One answer card: a number, a short table, or a history still building. Every figure is the Engine's, printed as given. */
export function AnswerCard({ card }: Readonly<{ card: AnswerCardData }>) {
  const insightsAllowed = useInsightsAllowed()
  // Every card button calls Insights (drill, save, pin, open Explore); a role without Insights gets the figure only.
  const actions = insightsAllowed ? cardActions(card) : []
  return (
    <Card size="sm" role="group" aria-label={card.label} className="gap-0 overflow-hidden rounded-ws-card border border-ws-line bg-ws-paper p-0 text-ws-ink shadow-none">
      <Cluster className="flex-wrap items-center gap-1.5 px-3.5 pt-3.5">
        <CardTitle className="text-[13px] font-semibold leading-5 text-ws-ink-2">{card.label}</CardTitle>
        <VerifiedBadge verified={card.verified} />
      </Cluster>
      <Stack className="gap-1.5 px-3.5 pb-3 pt-1.5">
        {card.kind === 'number' && <NumberBody card={card} />}
        {card.kind === 'table' && <TableBody card={card} />}
        {card.kind === 'building' && <CardDescription className="text-sm text-ws-ink-2">{buildingLineOf(card)}</CardDescription>}
      </Stack>
      <CardDescription className="border-t border-ws-line px-3.5 py-2 text-xs leading-4 text-ws-ink-3">{metaText(card)}</CardDescription>
      {actions.length > 0 && (
        <Cluster className="flex-wrap gap-1.5 border-t border-ws-line bg-ws-surface px-3.5 py-2.5">
          {actions.map((action) => <CardAction key={action.kind} card={card} action={action} />)}
        </Cluster>
      )}
    </Card>
  )
}

function VerifiedBadge({ verified }: Readonly<{ verified: boolean }>) {
  const badge = verifiedBadge(verified)
  return (
    <Badge className={`h-[22px] rounded-md px-2 text-[11px] ${badge.tone === 'checked' ? 'bg-ws-info-tint text-ws-info-ink' : 'bg-ws-amber-tint text-ws-amber-ink'}`}>
      {badge.text}
    </Badge>
  )
}

function NumberBody({ card }: Readonly<{ card: AnswerCardData }>) {
  return (
    <Stack className="min-w-0 gap-1">
      <Cluster className="flex-wrap items-baseline gap-x-2.5 gap-y-1">
        <CardTitle className="text-[26px] font-bold leading-8 tabular-nums">{card.value}</CardTitle>
        {card.change && <CardDescription className={`text-[13px] font-semibold ${TONE_CLASS[changeTone(card.change)]}`}>{card.change}</CardDescription>}
      </Cluster>
      {card.previous && <CardDescription className="text-xs">{`${previousLabelOf(card)}: ${card.previous}`}</CardDescription>}
      {card.sparkline && card.sparkline.length > 0 && <SparkBars heights={sparkBars(card.sparkline)} />}
    </Stack>
  )
}

/** The history bars: one per day, each as a percent of the tallest, 4 px apart, drawn under the figure. */
function SparkBars({ heights }: Readonly<{ heights: readonly number[] }>) {
  return (
    <div aria-hidden="true" className="mt-1 flex h-12 items-end gap-1">
      {heights.map((height, index) => <span key={index} className="flex-1 rounded-t-sm bg-ws-accent" style={{ height: `${String(height)}%` }} />)}
    </div>
  )
}

function TableBody({ card }: Readonly<{ card: AnswerCardData }>) {
  return (
    <Stack className="gap-1">
      {(card.rows ?? []).map((row) => (
        <Cluster key={row.label} className="items-baseline justify-between gap-3 text-[13px]">
          <CardDescription className="min-w-0 truncate text-[13px] text-ws-ink">{row.label}</CardDescription>
          <CardDescription className="shrink-0 text-[13px] tabular-nums text-ws-ink">{row.value}</CardDescription>
        </Cluster>
      ))}
    </Stack>
  )
}

/** The meta line: the exact dates and the comparison, the business clock and the freshness, as the Engine printed them. */
function metaText(card: AnswerCardData): string {
  const { meta } = card
  const period = meta.compared ? `${meta.period} vs ${meta.compared}` : meta.period
  const top = meta.shown !== undefined && meta.total !== undefined ? `Top ${String(meta.shown)} of ${String(meta.total)} · ` : ''
  return `${top}${period} · ${meta.zone}, ${meta.day_ends} · ${meta.as_of}`
}

type Dialog = { kind: 'drill'; target: DrillTarget } | { kind: 'save' } | { kind: 'pin' }

function CardAction({ card, action }: Readonly<{ card: AnswerCardData; action: AnswerAction }>) {
  if (action.kind === 'open_in_insights') return <OpenInInsights action={action} />
  return <DialogAction card={card} action={action} />
}

/** Open in Insights: Explore opens with the card's question, read as a saved report's is. */
function OpenInInsights({ action }: Readonly<{ action: AnswerAction }>) {
  const navigate = useNavigate()
  const open = () => {
    useAskAssistantStore.getState().close()
    void navigate({ to: '/workspace/insights/explore', search: insightsSearchOf(savedQuestionOf(action), format(new Date(), 'yyyy-MM-dd')) })
  }
  return <Button type="button" variant="secondary" className={ACTION_CLASS} onClick={open}>{action.label}</Button>
}

/** The buttons that open a dialog: the drill panel, the save dialog and the pin dialog. */
function DialogAction({ card, action }: Readonly<{ card: AnswerCardData; action: AnswerAction }>) {
  const [dialog, setDialog] = useState<Dialog | null>(null)
  const close = () => { setDialog(null) }
  const open = () => {
    const drill = drillTargetOf(card, action)
    if (action.kind === 'see_records' && drill) setDialog({ kind: 'drill', target: drill })
    else if (action.kind === 'save_as_report') setDialog({ kind: 'save' })
    else setDialog({ kind: 'pin' })
  }
  return (
    <>
      <Button type="button" variant="secondary" className={ACTION_CLASS} onClick={open}>{action.label}</Button>
      {dialog?.kind === 'drill' && <DrillPanel target={dialog.target} onClose={close} />}
      {dialog?.kind === 'save' && <SaveDialog card={card} action={action} onClose={close} />}
      {dialog?.kind === 'pin' && <PinHost card={card} action={action} onClose={close} />}
    </>
  )
}

/** Save as report: the card's question is saved as the Engine gave it. Only the administrator may share it with the shop. */
function SaveDialog({ card, action, onClose }: Readonly<{ card: AnswerCardData; action: AnswerAction; onClose: () => void }>) {
  const queryClient = useQueryClient()
  const [busy, setBusy] = useState(false)
  const [takenName, setTakenName] = useState<string | null>(null)
  const canShare = canShareReport(action)
  const visibility: ReportVisibility = canShare ? 'shop' : 'private'
  const submit = (draft: ReportDraft) => {
    setBusy(true)
    setTakenName(null)
    void writeCardReport(draft, action)
      .then(() => {
        void queryClient.invalidateQueries({ queryKey: ['explore', 'reports'] })
        toast.show({ message: 'Saved. It’s in the report picker.' })
        onClose()
      }, (failure: unknown) => {
        if (failure instanceof UndakitApiError && failure.code === 'reports.name_taken') setTakenName(draft.name)
        else toast.show({ message: failure instanceof Error ? failure.message : 'Couldn’t save the report. Try again.' })
      })
      .finally(() => { setBusy(false) })
  }
  return (
    <ReportDialog
      mode="save"
      initialName={card.label}
      initialVisibility={visibility}
      recordTitle={recordTitleOf(card)}
      canShare={canShare}
      takenName={takenName}
      busy={busy}
      onClose={onClose}
      onSubmit={submit}
    />
  )
}

function writeCardReport(draft: ReportDraft, action: AnswerAction): Promise<unknown> {
  return createSavedReport({ name: draft.name, visibility: draft.visibility, question: savedQuestionOf(action) })
}

/** Pin to dashboard: the dashboards load when the dialog opens; the tile keeps the card's question. */
function PinHost({ card, action, onClose }: Readonly<{ card: AnswerCardData; action: AnswerAction; onClose: () => void }>) {
  const navigate = useNavigate()
  const dashboards = useQuery({ queryKey: ['insights', 'dashboards'], queryFn: fetchDashboards, staleTime: 60_000, retry: false })
  const start = startDashboard(dashboards.data ?? [])
  if (!start) return null
  return (
    <PinDialog
      dashboards={dashboards.data ?? []}
      initialDashboard={start.name}
      initialLabel={card.label}
      question={savedQuestionOf(action)}
      onClose={onClose}
      onPinned={(dashboard) => {
        onClose()
        useAskAssistantStore.getState().close()
        toast.show({ message: `Pinned to ${dashboard.label}. The card keeps itself up to date.` })
        void navigate({ to: '/workspace/insights/$name', params: { name: dashboard.name } })
      }}
    />
  )
}
