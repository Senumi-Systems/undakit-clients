import { statusActionBetween } from '@/lib/api/status-actions'
import { Kbd } from '@/components/ui/kbd'
import { useEffect, useId, useRef, useState } from 'react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { ConfirmDialog } from '@/components/ui/confirm-dialog'
import { DesignIcon } from '@/components/ui/design-icon'
import { IconButton } from '@/components/ui/icon-button'
import { toast } from '@/components/ui/toast'
import { humanizeIdentifier } from '@/components/layout/module-navigation'
import { isTypingTarget } from '@/components/layout/keyboard-shortcuts'
import { useAuthStore } from '@/lib/auth-store'
import { useAskAssistantStore } from '@/lib/ask-assistant-store'
import { Sparkles } from 'lucide-react'
import { useKeyboardFit } from './record-panel-viewport'
import { Alert } from '@/components/ui/alert'
import { SkeletonRows } from '@/components/ui/skeleton'
import { PrintAction } from './PrintAction'
import { RecordEmailAction } from './RecordEmailAction'
import { RelatedDocs } from '@/components/forms/RelatedDocs'
import { useRealtimeConnection, useRealtimeDownNotice } from '@/lib/realtime'
import { RecordConflict } from './RecordConflict'
import { statusTone } from '@/lib/status-tone'
import { cn } from '@/lib/utils'
import { actionVerb, isDeletionState, panelActions, progressIndex, progressStates, type PanelAction } from './record-panel-model'
import { useSplitView } from './record-panel-route'
import { RecordActivity } from './RecordActivity'
import { RecordDetails } from './RecordDetails'
import { useRecordDocument } from './use-record-document'

export interface RecordPanelProps {
  doctype: string
  /** The record's name; empty while `creating`. */
  name: string
  /** A new record of the DocType: the panel opens in edit mode with defaults, and Save creates it. */
  creating?: boolean
  /** Called with the new record's name after a create, so the panel can switch to it. */
  onCreated?: (name: string) => void
  /** Values a new record starts with, such as the day a calendar started it on. */
  createDefaults?: Record<string, unknown>
  /** Opens the record in edit mode (a link to the record's edit route). */
  startEditing?: boolean
  /** 0-based position of this record in the list's current rows; -1 when it is not among them. */
  index: number
  total: number
  onPrevious: () => void
  onNext: () => void
  onClose: () => void
}

type PanelTab = 'details' | 'notes'

/** Opens Ask Assistant with this record and the page it is on as context. */
function AskAboutRecordButton({ doctype, name }: { doctype: string; name: string }) {
  const openAskAssistant = useAskAssistantStore((state) => state.openAskAssistant)
  return (
    <IconButton
      label="Ask about this record"
      title="Ask about this record"
      icon={<Sparkles />}
      iconSize={16}
      onClick={() => openAskAssistant({ pathname: window.location.pathname, doctype, documentName: name })}
    />
  )
}

// The record side panel: header (type, position, previous/next/close, title and status, workflow progress,
// actions, tabs) above the record body. Keys: J next, K previous, Esc close (or cancel an edit), E edit.
export function RecordPanel({ doctype, name, creating = false, createDefaults, onCreated, startEditing = false, index, total, onPrevious, onNext, onClose }: RecordPanelProps) {
  const titleId = useId()
  const panelRef = useRef<HTMLElement>(null)
  useKeyboardFit(panelRef)
  // At 1280px and wider (app width) the panel is the list page's right column (no shadow); narrower, it overlays the list.
  const split = useSplitView()
  const record = useRecordDocument({ doctype, name, creating, createDefaults, onSaved: () => setEditing(false), onCreated })
  const roles = useAuthStore((state) => state.user?.roles)
  const [tab, setTab] = useState<PanelTab>('details')
  const [editing, setEditing] = useState(creating || startEditing)
  const realtime = useRealtimeConnection()
  const realtimeDown = useRealtimeDownNotice(realtime)
  const [busyAction, setBusyAction] = useState<string | null>(null)
  const [pendingMove, setPendingMove] = useState<(() => void) | null>(null)
  const [pendingAction, setPendingAction] = useState<PanelAction | null>(null)

  const dt = record.dt
  const docData = record.docQuery.data
  // The draft-merged values once loaded; the saved record until then. The header and the body read the same values.
  const values = Object.keys(record.formData).length > 0 ? record.formData : docData
  // Submitted and cancelled records are locked; only drafts can be edited (and only with write permission).
  const canWrite = creating ? record.canCreate : record.canWrite && docData?.doc_status !== 1 && docData?.doc_status !== 2
  const label = dt ? humanizeIdentifier(dt.name) : humanizeIdentifier(doctype)
  const title = creating ? `New ${label.toLowerCase()}` : record.recordTitle
  const status = values?.[record.workflow?.state_field || 'status'] ?? null
  const states = progressStates(record.workflow)
  const current = progressIndex(states, status)
  const actions = panelActions(record.workflow, status, roles)
  const canPrevious = index > 0
  const canNext = index >= 0 && index < total - 1
  const position = index >= 0 ? `${index + 1} of ${total}` : ''
  const historyCount = record.historyQuery.data?.length ?? 0
  // Row fields per Table field: the hook loads each table's child DocType schema in Table-field order.
  const tableFields = (dt?.fields ?? []).filter((field) => field.fieldtype === 'Table')
  const childFieldsByTable = Object.fromEntries(tableFields.map((field, index) => [field.fieldname, record.childSchemaQueries?.[index]?.data?.doctype?.fields ?? field.child_fields ?? []]))

  // Moving to another record while a change is unsaved asks first.
  const requestMove = (move: () => void) => {
    if (editing && record.isDirty) setPendingMove(() => move)
    else move()
  }

  // Cancel (and Esc) leaves edit mode. Unsaved edits ask first; discarding them restores the saved record.
  const cancelEdit = () => {
    const leave = () => {
      // A new record has nothing saved to return to, so cancelling closes the panel.
      if (creating) {
        onClose()
        return
      }
      record.discardEdits()
      setEditing(false)
    }
    if (record.isDirty) setPendingMove(() => leave)
    else leave()
  }

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      // A confirm dialog owns the keyboard (its Escape closes it, not the panel).
      if (pendingMove || pendingAction) return
      // Ctrl/Cmd+Enter saves from any field while editing.
      if (editing && (event.ctrlKey || event.metaKey) && event.key === 'Enter') {
        event.preventDefault()
        void record.handleSave()
        return
      }
      if (isTypingTarget(event.target) || event.ctrlKey || event.metaKey || event.altKey) return
      if (event.key === 'Escape') {
        event.preventDefault()
        if (editing) cancelEdit()
        else onClose()
      } else if (event.key === 'j' && canNext) requestMove(onNext)
      else if (event.key === 'k' && canPrevious) requestMove(onPrevious)
      else if (event.key === 'e' && canWrite && !editing) setEditing(true)
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  })

  // Runs a workflow move. An ordinary move offers Undo (back to the status it left); a destructive one was confirmed first.
  const runAction = async (action: PanelAction) => {
    const from = String(status)
    const target = action.transition.to
    setBusyAction(action.transition.action)
    try {
      await record.transitionTo(target)
      if (action.variant === 'destructive') {
        toast.show({ message: isDeletionState(target) ? `${record.recordTitle} deleted` : `${record.recordTitle} moved to ${target}` })
      } else {
        // Undo is offered only when an action leads back to the status it left.
        const undo = statusActionBetween(record.workflow, target, from) ? () => void undoMove(from) : undefined
        toast.show({ message: `${record.recordTitle} moved to ${target}`, undo: undo })
      }
    } catch (error) {
      toast.show({ message: error instanceof Error ? error.message : 'Could not change this record.' })
    } finally {
      setBusyAction(null)
    }
  }

  const undoMove = async (from: string) => {
    try {
      await record.transitionTo(from)
    } catch (error) {
      toast.show({ message: error instanceof Error ? error.message : 'Could not undo this change.' })
    }
  }

  // Destructive moves (into a danger state) ask first; the rest run now.
  const startAction = (action: PanelAction) => {
    if (action.variant === 'destructive') setPendingAction(action)
    else void runAction(action)
  }

  const loadFailed = record.schemaQuery.isError || record.docQuery.isError

  return (
    <section
      ref={panelRef}
      role="dialog"
      aria-modal="false"
      aria-labelledby={titleId}
      className={cn('fixed bottom-0 right-0 top-[52px] z-[15] flex w-[min(600px,100%)] flex-col border-l border-ws-line bg-ws-paper @max-[760px]/ws:left-0 @max-[760px]/ws:top-2 @max-[760px]/ws:bottom-0 @max-[760px]/ws:z-[45] @max-[760px]/ws:w-auto @max-[760px]/ws:rounded-t-2xl @max-[760px]/ws:border-l-0 @max-[760px]/ws:shadow-[0_-12px_40px_var(--ws-shade-3)]', !split && 'shadow-[-16px_0_40px_var(--ws-shade-2)]')}
      data-mode={editing ? 'edit' : 'view'}
      data-layout={split ? 'split' : 'overlay'}
    >
      <div className="flex flex-col gap-2.5 border-b border-ws-line px-[18px] pt-3.5">
        <span aria-hidden="true" className="-mt-1.5 mx-auto hidden h-[5px] w-10 rounded-full bg-ws-line-strong @max-[760px]/ws:block" />
        <div className="flex items-center gap-2">
          <span className="text-xs font-semibold text-ws-ink-3">{label}</span>
          <span className="flex-1" />
          {position && <span className="text-xs text-ws-ink-3">{position}</span>}
          {!creating && <AskAboutRecordButton doctype={doctype} name={name} />}
          <IconButton label="Previous record" title="Previous (K)" icon={<DesignIcon name="chevronUp" size={16} />} disabled={!canPrevious} onClick={() => requestMove(onPrevious)} iconSize={16} />
          <IconButton label="Next record" title="Next (J)" icon={<DesignIcon name="chevronDown" size={16} />} disabled={!canNext} onClick={() => requestMove(onNext)} iconSize={16} />
          <IconButton label="Close" title="Close (Esc)" icon={<DesignIcon name="close" size={16} />} onClick={onClose} iconSize={16} />
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <h2 id={titleId} className="m-0 text-xl font-bold tracking-[-0.01em]">{title}</h2>
          {status != null && status !== '' && <Badge tone={statusTone(status, { workflow: record.workflow, docStatus: docData?.doc_status })}>{String(status)}</Badge>}
        </div>
        {states.length > 0 && (
          <ol aria-label={`Progress: ${current + 1} of ${states.length}`} className="m-0 flex list-none gap-1 p-0">
            {states.map((state, stepIndex) => {
              const done = current >= 0 && stepIndex < current
              const isCurrent = stepIndex === current
              return (
                <li
                  key={state.state}
                  aria-current={isCurrent ? 'step' : undefined}
                  aria-label={`Progress: step ${stepIndex + 1} of ${states.length}, ${state.state}`}
                  className="flex min-w-0 flex-1 flex-col gap-[5px]"
                >
                  <span className={cn('h-1 rounded-full', done && 'bg-ws-accent', isCurrent && 'bg-ws-ink', !done && !isCurrent && 'bg-ws-line')} />
                  <span className={cn('truncate text-xs', done || isCurrent ? 'text-ws-ink' : 'text-ws-ink-3', isCurrent ? 'font-bold' : 'font-medium')}>{state.state}</span>
                </li>
              )
            })}
          </ol>
        )}
        {!editing && (actions.length > 0 || canWrite || (!creating && !!docData)) && (
          // TODO(design-data): action shortcut keys need a field on workflow transitions; no key is shown until config provides one.
          <div className="flex flex-wrap gap-1.5">
            {actions.map((action) => (
              <Button key={action.transition.action} type="button" variant={action.variant} disabled={busyAction !== null} onClick={() => startAction(action)}>
                {action.transition.action}
              </Button>
            ))}
            {canWrite && (
              <Button type="button" variant="outline" aria-keyshortcuts="E" onClick={() => setEditing(true)}>
                Edit<Kbd keys="E" />
              </Button>
            )}
            {!creating && docData && <PrintAction label="Print / Reprint" subject={{ record: doctype, name }} />}
            {!creating && docData && <RecordEmailAction doctype={doctype} name={name} />}
          </div>
        )}
        {!creating && <div role="tablist" className="flex gap-0.5">
          {([
            { id: 'details', label: 'Details' },
            { id: 'notes', label: 'Notes and history' },
          ] as const).map((item) => {
            const selected = tab === item.id
            return (
              <button
                key={item.id}
                type="button"
                role="tab"
                aria-selected={selected}
                onClick={() => setTab(item.id)}
                className={cn('h-[38px] border-b-2 px-2.5 text-sm font-semibold', selected ? 'border-ws-ink text-ws-ink' : 'border-transparent text-ws-ink-3')}
              >
                {item.label}
                {item.id === 'notes' && <span className="ml-1.5 font-medium text-ws-ink-3">{historyCount}</span>}
              </button>
            )
          })}
        </div>}
      </div>
      <div className="flex min-h-0 flex-1 flex-col gap-5 overflow-auto px-[18px] pb-6 pt-4 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {record.draftStorageError && <Alert summary={record.draftStorageError} />}
        {!creating && realtimeDown && (
          <p role="status" className="text-xs text-ws-amber-ink">Live updates paused. Changes by others appear when you reload.</p>
        )}
        {record.error && <Alert summary={record.error} />}
        {record.conflictLatest && (
          <RecordConflict
            latest={record.conflictLatest}
            formData={record.formData}
            collidingFields={record.collidingFields}
            choices={record.conflictChoices}
            onChoose={(fieldname, choice) => record.setConflictChoices((current) => ({ ...current, [fieldname]: choice }))}
            onMerge={record.mergeLatestChanges}
          />
        )}
        {loadFailed ? <p role="alert" className="py-6 text-sm text-ws-red">Could not load this record. Close the panel and try again.</p>
          : (!creating && !docData) || !dt || !values || record.childSchemasLoading ? <SkeletonRows label="record" rows={6} columns={1} className="py-3" />
            : tab === 'details' ? (
              <>
                <RecordDetails
                  doctype={dt}
                  values={values}
                  editing={editing}
                  currency={record.currency}
                  currencyPrecision={record.currencyPrecision}
                  workflow={record.workflow}
                  childFields={childFieldsByTable}
                  fieldErrors={record.fieldErrors}
                  onChange={record.handleFieldChange}
                  onRowsChange={record.handleRowsChange}
                />
                {!creating && <RelatedDocs doctype={doctype} name={name} />}
              </>
            ) : (
              <RecordActivity entries={record.historyQuery.data ?? []} labels={record.historyUserLabels} />
            )}
      </div>
      {editing && (
        <div className="flex justify-end gap-2 border-t border-ws-line bg-ws-paper px-[18px] py-3 @max-[760px]/ws:pb-[calc(0.75rem+env(safe-area-inset-bottom))]">
          {record.isDirty && !creating && <span className="mr-auto self-center text-xs text-ws-ink-3" aria-live="polite">{record.changedFields.length} {record.changedFields.length === 1 ? 'field' : 'fields'} changed</span>}
          <Button type="button" variant="outline" onClick={cancelEdit}>
            Cancel<Kbd keys="Esc" />
          </Button>
          <Button type="button" aria-busy={record.saving} disabled={record.saving} onClick={() => void record.handleSave()}>
            {creating ? 'Create' : 'Save'}<Kbd keys={['Ctrl', 'Enter']} inverse />
          </Button>
        </div>
      )}
      {/* TODO(design-data): consequence sentence from config (e.g. stock and balance effects). */}
      <ConfirmDialog
        open={pendingAction !== null}
        onOpenChange={(open) => { if (!open) setPendingAction(null) }}
        title={`${actionVerb(pendingAction?.transition.action ?? '')} ${record.recordTitle}?`}
        description={pendingAction && isDeletionState(pendingAction.transition.to)
          ? 'The draft is removed. This can’t be undone.'
          : `${record.recordTitle} stays in the records as ${(pendingAction?.transition.to ?? '').toLowerCase()}.`}
        cancelLabel="Keep it"
        confirmLabel={pendingAction?.transition.action ?? 'Confirm'}
        variant="destructive"
        onConfirm={() => {
          const action = pendingAction
          setPendingAction(null)
          if (action) void runAction(action)
        }}
      />
      <ConfirmDialog
        open={pendingMove !== null}
        onOpenChange={(open) => { if (!open) setPendingMove(null) }}
        title="Discard your changes?"
        description={`Your edits to ${creating ? 'this new record' : record.recordTitle} are not saved.`}
        cancelLabel="Keep editing"
        confirmLabel="Discard"
        variant="destructive"
        onConfirm={() => { pendingMove?.(); setPendingMove(null) }}
      />
    </section>
  )
}
