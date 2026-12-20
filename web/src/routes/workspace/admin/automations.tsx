import { Checkbox } from '@/components/ui/checkbox'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { Link } from '@tanstack/react-router'
import { AlertCircle, CheckCircle2, RotateCcw, Workflow } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { fetchConfigHeadSnapshot, doctypesQueryKey, fetchDoctypes, fetchNavigation, navigationQueryKey } from '@/lib/api/system'
import { fetchWorkflowCapabilities, fetchWorkflowDefinition, fetchWorkflowRunHistory, listWorkflowDefinitions, listWorkflowPreviews, listWorkflowRuns, previewWorkflowDefinition, saveWorkflowConfigurationDraft, validateWorkflowDefinition, workflowRunActorLabel, type WorkflowPreviewRun, type WorkflowTableCapability } from '@/lib/api/workflows'
import type { ConfigurationDraftResultV2, ValidationResult, WorkflowDefinition } from '@/generated/engine-v2'
import { UndakitApiError } from '@/lib/api/client'
import { WorkflowNodeEditor } from './workflow-node-editor'
import { Input, SelectField } from '@/components/ui/primitives'
import { DatePicker } from '@/components/ui/date-picker'

const DRAFT_KEY = 'undakit.workflow-editor.draft.v1'
const starterDefinition: WorkflowDefinition = {
  id: 'new-workflow', version: 1, entry: 'finish',
  steps: [{ id: 'finish', kind: 'end', end: { outcome: 'complete' } }],
}

function explainWorkflowIssue(issue: ValidationResult['issues'][number]) {
  const detail = issue.detail.toLowerCase()
  if (detail.includes('approval templates require a server policy')) return 'Approvals need a workspace policy to choose the reviewer. Ask an administrator to configure it before publishing.'
  if (detail.includes('human outcomes must cover every response')) return 'Connect every response shown on the approval step, including Return for changes, to a next step.'
  if (detail.includes('assignment must have between')) return 'This reviewer is chosen by workspace policy. Remove the manual assignment and ask an administrator to configure that policy.'
  if (detail.includes('response is not allowed for request kind')) return 'Remove the response path that does not apply to this type of request.'
  return issue.detail
}

function loadDraft(): WorkflowDefinition {
  if (typeof window === 'undefined') return starterDefinition
  try {
    const parsed = JSON.parse(window.localStorage.getItem(DRAFT_KEY) || 'null')
    if (parsed && typeof parsed.id === 'string' && Array.isArray(parsed.steps)) return parsed as WorkflowDefinition
  } catch { /* ignore an invalid old local draft */ }
  return starterDefinition
}

function WorkflowRunRow({ run }: { run: import('@/generated/engine-v2').WorkflowInstance }) {
  const [open, setOpen] = useState(false)
  const history = useQuery({ queryKey: ['workflow-run-history', run.id], queryFn: () => fetchWorkflowRunHistory(run.id), enabled: open })
  return <details className="border-b last:border-b-0" onToggle={(event) => setOpen((event.currentTarget as HTMLDetailsElement).open)}>
    <summary className="flex cursor-pointer flex-wrap items-center gap-x-3 gap-y-1 py-3 text-sm">
      <span className="min-w-0 flex-1 truncate font-medium">{run.subject.kind} · {run.subject.id}</span>
      <span className="text-muted-foreground">{run.status.replaceAll('_', ' ')}</span>
      <time className="text-xs text-muted-foreground" dateTime={run.updated_at}>{new Date(run.updated_at).toLocaleString()}</time>
    </summary>
    <ol className="mb-3 ml-2 space-y-2 border-l pl-4">
      {history.isLoading && <li className="text-xs text-muted-foreground">Loading run steps…</li>}
      {history.error && <li className="text-xs text-destructive">Run history could not be loaded.</li>}
      {history.data?.map((entry) => <li key={entry.sequence} className="text-xs">
        <span className="font-medium">{entry.step_id.replaceAll('-', ' ')}</span><span className="mx-2 text-muted-foreground">{entry.status.replaceAll('_', ' ')}</span>
        {workflowRunActorLabel(entry.actor_id) && <span className="mr-2 text-muted-foreground">by {workflowRunActorLabel(entry.actor_id)}</span>}
        <time className="text-muted-foreground" dateTime={entry.created_at}>{new Date(entry.created_at).toLocaleString()}</time>
        {entry.detail && <p className="mt-1 text-destructive">{entry.detail}</p>}
      </li>)}
      {!history.isLoading && !history.data?.length && !history.error && <li className="text-xs text-muted-foreground">No steps recorded yet.</li>}
    </ol>
  </details>
}

export function AutomationPanel({ embedded = false }: { embedded?: boolean }) {
  const navigation = useQuery({ queryKey: navigationQueryKey(), queryFn: fetchNavigation, staleTime: 5 * 60_000 })
  const queryClient = useQueryClient()
  const [definition, setDefinition] = useState<WorkflowDefinition>(loadDraft)
  const [inputDrafts, setInputDrafts] = useState<Record<string, string>>({})
  const [validatedDefinition, setValidatedDefinition] = useState<string | null>(null)
  const [validation, setValidation] = useState<ValidationResult | null>(null)
  const [sampleRecord, setSampleRecord] = useState<Record<string, unknown>>({})
  const [preview, setPreview] = useState<WorkflowPreviewRun | null>(null)
  const [previewedDefinition, setPreviewedDefinition] = useState<string | null>(null)
  const [published, setPublished] = useState<ConfigurationDraftResultV2 | null>(null)
  const [publishKey, setPublishKey] = useState<string | null>(null)
  const [draftSaveUncertain, setDraftSaveUncertain] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [goal, setGoal] = useState<'notify' | 'approve' | 'status' | null>(null)

  const supported = navigation.data?.supported_capabilities?.includes('workflow.orchestration.v2') ?? false
  const administrator = navigation.data?.admin_capabilities?.includes('automations') ?? false
  const definitions = useQuery({ queryKey: ['workflow-definitions'], queryFn: listWorkflowDefinitions, enabled: supported && administrator })
  const runs = useQuery({ queryKey: ['workflow-runs'], queryFn: listWorkflowRuns, enabled: supported && administrator, refetchInterval: 15000 })
  const previewRuns = useQuery({ queryKey: ['workflow-previews'], queryFn: listWorkflowPreviews, enabled: supported && administrator, refetchInterval: 15000 })
  const tables = useQuery({ queryKey: doctypesQueryKey(), queryFn: fetchDoctypes, enabled: supported && administrator, staleTime: 5 * 60_000 })
  const selectedTable = definition.trigger?.table || ''
  const tableCapabilities = useQuery({ queryKey: ['workflow-capabilities', selectedTable], queryFn: () => fetchWorkflowCapabilities(selectedTable), enabled: !!selectedTable && supported && administrator })
  const fingerprint = JSON.stringify(definition)
  const sampleFields = (tableCapabilities.data?.fields || []).filter((field) => definition.steps.some((step) => step.kind === 'condition' && step.condition.field?.field === field.name))

  const updateDefinition = (next: WorkflowDefinition) => {
    setDefinition(next)
    setValidatedDefinition(null)
    setValidation(null)
    setPreview(null)
    setPreviewedDefinition(null)
    setPublished(null)
    setPublishKey(null)
    setDraftSaveUncertain(false)
    setError(null)
    try { window.localStorage.setItem(DRAFT_KEY, JSON.stringify(next)) } catch { /* browser storage may be unavailable */ }
  }

  const validate = async () => {
    setBusy(true); setError(null); setPublished(null)
    try {
      const actionIDs = new Set(definition.steps.filter((step) => step.kind === 'action').map((step) => step.id))
      for (const [stepID, raw] of Object.entries(inputDrafts)) {
        if (!actionIDs.has(stepID)) continue
        try { JSON.parse(raw) } catch { throw new Error(`The input values for “${stepID}” must be valid JSON.`) }
      }
      const result = await validateWorkflowDefinition(definition)
      setValidation(result)
      setValidatedDefinition(result.valid ? fingerprint : null)
      setPreview(null); setPreviewedDefinition(null)
    } catch (cause) {
      setValidation(null); setValidatedDefinition(null)
      setError(cause instanceof UndakitApiError ? cause.message : cause instanceof Error ? cause.message : 'The workflow could not be validated.')
    } finally { setBusy(false) }
  }

  const testPreview = async () => {
    setBusy(true); setError(null); setPreview(null); setPreviewedDefinition(null)
    try {
      const result = await previewWorkflowDefinition(definition, sampleRecord)
      setPreview(result)
      void queryClient.invalidateQueries({ queryKey: ['workflow-previews'] })
      if (result.status !== 'succeeded') throw new Error(result.failure || 'The workflow preview could not be completed.')
      setPreviewedDefinition(fingerprint)
    } catch (cause) {
      setError(cause instanceof UndakitApiError ? cause.message : cause instanceof Error ? cause.message : 'The workflow preview could not be completed.')
    } finally { setBusy(false) }
  }

  const publish = async () => {
    if (!validation?.valid || validatedDefinition !== fingerprint || previewedDefinition !== fingerprint) return
    setBusy(true); setError(null)
    const key = publishKey ?? crypto.randomUUID()
    setPublishKey(key)
    try {
      let draftVersionId: string | undefined
      let baseVersionId: string | undefined
      try {
        const head = await fetchConfigHeadSnapshot()
        if (head.status === 'Draft') draftVersionId = head.version_id
        else baseVersionId = head.version_id
      } catch (cause) {
        if (!(cause instanceof UndakitApiError && cause.status === 404)) throw cause
      }
      const result = await saveWorkflowConfigurationDraft(definition, key, draftVersionId, baseVersionId)
      setPublished(result); setPublishKey(null); setDraftSaveUncertain(false)
      void queryClient.invalidateQueries({ queryKey: ['admin', 'versions'] })
      void queryClient.invalidateQueries({ queryKey: ['admin', 'config-head-snapshot'] })
    } catch (cause) {
      // proposal_id is not an idempotency key. Do not retry an ambiguous save
      // because the Engine may already have created the draft.
      if (!(cause instanceof UndakitApiError) || cause.status >= 500) {
        setDraftSaveUncertain(true)
        setPublishKey(null)
      }
      setError(cause instanceof UndakitApiError ? cause.message : cause instanceof Error ? cause.message : 'The configuration draft could not be saved.')
    } finally { setBusy(false) }
  }

  const editPublished = async (id: string, version: number) => {
    setBusy(true); setError(null)
    try {
      const loaded = await fetchWorkflowDefinition(id, version)
      const next = { ...loaded.definition, version: loaded.reference.version + 1 }
      setDefinition(next); setInputDrafts({}); setValidation(null); setValidatedDefinition(null); setPreview(null); setPreviewedDefinition(null); setPublished(null); setPublishKey(null); setDraftSaveUncertain(false)
      try { window.localStorage.setItem(DRAFT_KEY, JSON.stringify(next)) } catch { /* browser storage may be unavailable */ }
    } catch (cause) {
      setError(cause instanceof UndakitApiError ? cause.message : cause instanceof Error ? cause.message : 'This workflow could not be opened.')
    } finally { setBusy(false) }
  }

  const resetDraft = () => {
    if (typeof window !== 'undefined') window.localStorage.removeItem(DRAFT_KEY)
    setInputDrafts({}); setDefinition(starterDefinition); setValidation(null); setValidatedDefinition(null); setPreview(null); setPreviewedDefinition(null); setPublished(null); setPublishKey(null); setDraftSaveUncertain(false); setError(null)
  }

  const selectGoal = (nextGoal: 'notify' | 'approve' | 'status') => {
    setGoal(nextGoal)
    const trigger = definition.trigger || { kind: 'record.created', table: selectedTable, watched_fields: [] }
    const done = { id: 'done', kind: 'end' as const, end: { outcome: 'complete' } }
    if (nextGoal === 'notify') {
      updateDefinition({ ...definition, trigger, entry: 'send-email', steps: [
        { id: 'send-email', kind: 'action', action: { name: 'email.send', version: 1, input_schema: 'undakit.email.send', input: {}, next: 'done' } }, done,
      ] })
    } else if (nextGoal === 'status') {
      updateDefinition({ ...definition, trigger, entry: 'update-status', steps: [
        { id: 'update-status', kind: 'action', action: { name: 'record.update_status', version: 1, input_schema: 'undakit.record.update_status', input: { transition_action: '' }, next: 'done' } }, done,
      ] })
    } else {
      updateDefinition({ ...definition, trigger, entry: 'review', steps: [
        { id: 'review', kind: 'human', human: { request: { kind: 'approval', subject: 'instance_subject', title: 'Review this record', message: 'Please review this record.', policy_id: '', due_after_seconds: 86400 }, outcomes: { approve: 'approved', reject: 'declined', return_for_changes: 'changes' }, on_expired: 'declined', on_cancelled: 'declined', on_stale: 'changes' } },
        { id: 'approved', kind: 'end', end: { outcome: 'approved' } },
        { id: 'declined', kind: 'end', end: { outcome: 'declined' } },
        { id: 'changes', kind: 'end', end: { outcome: 'return_for_changes' } },
      ] })
    }
  }

  const contentClass = embedded ? 'space-y-5' : 'undakit-page-frame undakit-page-frame--wide space-y-5'
  if (navigation.isLoading) return <main className={contentClass}><p className="text-sm text-muted-foreground">Checking workflow access…</p></main>

  return <main className={contentClass}>
    {!embedded && <header className="undakit-page-header"><div><p className="undakit-page-eyebrow">Administrator</p><h1 className="undakit-page-title flex items-center gap-2"><Workflow className="h-5 w-5" />Automations</h1><p className="undakit-page-description">Connect actions, decisions, approvals, and waits into a process that can resume safely.</p></div></header>}
    {(!supported || !administrator) ? <div className="rounded-xl border border-dashed p-6 text-sm text-muted-foreground" role="status">{!supported ? 'Multi-step automation is not enabled for this workspace.' : 'Administrator access is required to publish workflows.'}</div> : <>
      <section className="border-b pb-4" aria-label="Recent automation runs">
        <div className="mb-1 flex items-baseline justify-between gap-3"><h2 className="text-base font-semibold">Recent runs</h2><span className="text-xs text-muted-foreground">Updates automatically</span></div>
        {runs.isLoading ? <p className="py-3 text-sm text-muted-foreground">Loading runs…</p> : runs.error ? <p className="py-3 text-sm text-destructive">Run history is unavailable.</p> : runs.data?.length ? runs.data.map((run) => <WorkflowRunRow key={run.id} run={run} />) : <p className="py-3 text-sm text-muted-foreground">Record-triggered workflows appear here after a record is created or edited.</p>}
      </section>
      {previewRuns.data?.length ? <section className="border-b pb-4" aria-label="Recent workflow previews"><h2 className="mb-1 text-base font-semibold">Recent previews</h2><ul className="divide-y">{previewRuns.data.slice(0, 5).map((run) => <li key={run.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 py-2 text-xs"><span className="min-w-0 flex-1 truncate font-medium">{run.definition_id} · v{run.definition_version}</span><span className={run.status === 'succeeded' ? 'text-emerald-700' : 'text-destructive'}>{run.status}</span>{run.failure && <span className="w-full text-destructive">{run.failure}</span>}<time className="text-muted-foreground" dateTime={run.created_at}>{new Date(run.created_at).toLocaleString()}</time></li>)}</ul></section> : null}
      <section className="space-y-4" aria-label="Multi-step automation editor">
        <section className="space-y-3" aria-label="Choose an automation goal">
          <div><h2 className="text-base font-semibold">What should happen?</h2><p className="text-sm text-muted-foreground">Choose a common goal. You can add more steps after.</p></div>
          <div className="grid gap-2 sm:grid-cols-3">
            {([
              ['notify', 'Notify someone', 'Send an email when a record changes'],
              ['approve', 'Get approval', 'Ask the right person to decide'],
              ['status', 'Move records through statuses', 'Update a status as work progresses'],
            ] as const).map(([key, title, detail]) => <button key={key} type="button" aria-pressed={goal === key} onClick={() => selectGoal(key)} className={`min-h-20 rounded-lg border px-4 py-3 text-left transition-colors ${goal === key ? 'border-primary bg-primary/5' : 'bg-background hover:bg-muted/50'}`}><span className="block text-sm font-semibold">{title}</span><span className="mt-1 block text-xs text-muted-foreground">{detail}</span></button>)}
          </div>
        </section>
        <section className="space-y-3 border-t pt-4" aria-label="Choose a table trigger">
          <div><h2 className="text-base font-semibold">When should it start?</h2><p className="text-sm text-muted-foreground">Automations run on records created or edited in the table.</p></div>
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="block space-y-1 text-xs font-medium text-muted-foreground">Table<SelectField className="w-full" value={selectedTable} onChange={(event) => updateDefinition({ ...definition, trigger: { kind: definition.trigger?.kind || 'record.created', table: event.target.value, watched_fields: [] } })}><option value="">Choose a table</option>{(tables.data || []).filter((table) => !table.is_child_table).map((table) => <option key={table.name} value={table.name}>{table.name.replaceAll('_', ' ')}</option>)}</SelectField></label>
            <label className="block space-y-1 text-xs font-medium text-muted-foreground">Start when<SelectField className="w-full" value={definition.trigger?.kind || ''} disabled={!selectedTable} onChange={(event) => updateDefinition({ ...definition, trigger: { kind: event.target.value, table: selectedTable, watched_fields: event.target.value === 'record.updated' ? definition.trigger?.watched_fields || [] : [] } })}><option value="">Choose when</option><option value="record.created">A record is created</option><option value="record.updated">A record is edited</option></SelectField></label>
          </div>
          {definition.trigger?.kind === 'record.updated' && (tableCapabilities.data?.fields.length || 0) > 0 && <details className="text-sm"><summary className="cursor-pointer font-medium">Only run when certain fields change <span className="font-normal text-muted-foreground">(optional)</span></summary><div className="mt-2 flex flex-wrap gap-x-4 gap-y-2">{tableCapabilities.data?.fields.map((field) => <Checkbox key={field.name} checked={definition.trigger?.watched_fields?.includes(field.name) || false} onChange={(event) => { const current = new Set(definition.trigger?.watched_fields || []); event.target.checked ? current.add(field.name) : current.delete(field.name); updateDefinition({ ...definition, trigger: { ...definition.trigger!, watched_fields: [...current] } }) }}>{field.label || field.name}</Checkbox>)}</div></details>}
        </section>
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <label className="block min-w-56 flex-1 text-xs font-medium text-muted-foreground">Automation name<input className="mt-1 h-10 w-full rounded-md border border-input bg-background px-3 text-sm text-foreground" value={definition.id} onChange={(event) => updateDefinition({ ...definition, id: event.target.value.trim().toLowerCase().replace(/[^a-z0-9_-]+/g, '-') || 'new-workflow' })} placeholder="e.g. approve-purchase" /></label>
          <Button type="button" variant="ghost" size="sm" onClick={resetDraft}><RotateCcw className="mr-2 h-4 w-4" />Start a new draft</Button>
        </div>
        <details className="undakit-workflow-published"><summary className="cursor-pointer text-sm font-medium">Open a published workflow{definitions.data?.length ? ` · ${definitions.data.length}` : ''}</summary><div className="py-2">{definitions.isLoading ? <p className="text-xs text-muted-foreground">Loading workflows…</p> : definitions.data?.length ? <div className="flex flex-wrap gap-2">{definitions.data.map((item) => <Button key={item.definition_id} type="button" size="sm" variant="outline" disabled={busy} onClick={() => void editPublished(item.definition_id, item.version)}>{item.definition_id} · v{item.version}</Button>)}</div> : <p className="text-xs text-muted-foreground">No published workflows yet.</p>}<p className="mt-2 text-xs text-muted-foreground">Opening one creates a new version; running work keeps its original version.</p></div></details>
        <WorkflowNodeEditor definition={definition} fields={tableCapabilities.data} approvalPolicies={tableCapabilities.data?.approval_policies || []} approvalAvailability={tableCapabilities.data?.approval_availability || []} onChange={updateDefinition} inputDrafts={inputDrafts} onInputDraftChange={(stepID, value) => { setInputDrafts((previous) => ({ ...previous, [stepID]: value })); setValidation(null); setValidatedDefinition(null); setPublished(null); setPublishKey(null); setDraftSaveUncertain(false); setError(null) }} />
        <p className="mt-4 border-t pt-3 text-xs text-muted-foreground">Saving creates a configuration draft. Review its impact and activate it from Configuration versions.</p>
      </section>
      <section className="undakit-workflow-validation space-y-3" aria-label="Validate and save workflow draft">
        <div><h3 className="font-semibold">Try it, then save for review</h3><p className="mt-1 text-sm text-muted-foreground">Preview uses a sample record. It never sends email, changes records, or creates approval requests.</p></div>
        {sampleFields.length > 0 && <fieldset className="space-y-3 rounded-lg border p-3">
          <legend className="px-1 text-sm font-medium">Example values for this test</legend>
          <p className="text-xs text-muted-foreground">Choose values for the fields used in your conditions. This test will not change real records.</p>
          {sampleFields.map((field) => {
            const value = sampleRecord[field.name]
            const setValue = (next: unknown) => {
              setSampleRecord((previous) => {
                const updated = { ...previous }
                if (next === '' || next === undefined) delete updated[field.name]
                else updated[field.name] = next
                return updated
              })
              setPreview(null); setPreviewedDefinition(null)
            }
            const numeric = ['Int', 'Float', 'Currency', 'Percent'].includes(field.type)
            const options = field.options?.split(/[\n,]/).map((option) => option.trim()).filter(Boolean) || []
            return <label key={field.name} className="block space-y-1 text-xs font-medium text-muted-foreground">{field.label || field.name}
              {options.length > 0 ? <SelectField  value={String(value ?? '')} onChange={(event) => setValue(event.target.value)}><option value="">Choose a value</option>{options.map((option) => <option key={option} value={option}>{option}</option>)}</SelectField>
                : field.type === 'Check' ? <SelectField  value={value === true ? 'true' : value === false ? 'false' : ''} onChange={(event) => setValue(event.target.value === '' ? '' : event.target.value === 'true')}><option value="">Choose yes or no</option><option value="true">Yes</option><option value="false">No</option></SelectField>
                  : field.type === 'Date' ? <DatePicker id={`automation-${field.name}`} label={field.label || field.name} mode="date" value={String(value ?? '')} onChange={(next) => setValue(next)} />
                  : <Input type={numeric ? 'number' : 'text'} value={String(value ?? '')} onChange={(event) => setValue(numeric ? (event.target.value === '' ? '' : Number(event.target.value)) : event.target.value)} />}
            </label>
          })}
        </fieldset>}
        {error && <p className="flex items-start gap-2 text-sm text-destructive" role="alert"><AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />{error}</p>}
        {validation && <div className="space-y-2" role="status"><p className={validation.valid ? 'flex items-center gap-2 text-sm text-emerald-700' : 'text-sm text-destructive'}>{validation.valid && <CheckCircle2 className="h-4 w-4" />}{validation.valid ? 'Ready to save for review.' : 'Fix these items before saving.'}</p>{validation.issues.map((issue, index) => <p key={`${issue.path}:${issue.code}:${index}`} className="text-sm text-destructive">{explainWorkflowIssue(issue)}</p>)}</div>}
      {published && <p className="text-sm text-emerald-700" role="status">Saved configuration draft v{published.version_num}. Review it in <Link className="font-medium underline underline-offset-2" to="/workspace/admin/versions">Configuration versions</Link> before activating it.</p>}
      {draftSaveUncertain && <p className="text-sm text-amber-800" role="status">The save result is unclear. Check <Link className="font-medium underline underline-offset-2" to="/workspace/admin/versions">Configuration versions</Link> before trying again.</p>}
        {preview && <div className="rounded-lg border p-3" role="status"><p className="mb-2 text-sm font-medium">{preview.status === 'succeeded' ? `Preview path · ${preview.outcome || 'decision or wait'}` : 'Preview did not complete'}</p>{preview.failure && <p className="mb-2 text-xs text-destructive">{preview.failure}</p>}<ol className="space-y-1 text-xs text-muted-foreground">{(preview.steps ?? []).map((step, index) => <li key={`${step.step_id}-${index}`}><span className="font-medium text-foreground">{step.step_id.replaceAll('-', ' ')}</span> · {step.result}</li>)}</ol></div>}
        <div className="flex flex-wrap gap-2"><Button type="button" variant="outline" onClick={() => void validate()} disabled={busy}>{busy ? 'Checking…' : 'Check workflow'}</Button><Button type="button" variant="outline" onClick={() => void testPreview()} disabled={busy || !validation?.valid || validatedDefinition !== fingerprint}>{busy ? 'Previewing…' : 'Preview with sample'}</Button>{validation?.valid && validatedDefinition === fingerprint && previewedDefinition === fingerprint && preview?.status === 'succeeded' && !published && !draftSaveUncertain && <Button type="button" onClick={() => void publish()} disabled={busy}>{publishKey ? 'Retry save' : 'Save draft for review'}</Button>}</div>
      </section>
    </>}
  </main>
}

export default function AdminProcessesPage() { return <AutomationPanel /> }
