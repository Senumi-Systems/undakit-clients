import { SelectField } from '@/components/ui/select-field'
import { UndakitApiError } from '@/lib/api/client'
import { Link, useNavigate, useRouterState } from '@tanstack/react-router'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useState, useCallback, useEffect, type Dispatch, type SetStateAction } from 'react'
import { doctypesQueryKey, fetchDoctypes, fetchConfigHeadSnapshot, createDoctype, updateDoctype, saveDoctypeAndScreensDraft, saveUpdatedDoctypeDraft } from '@/lib/api/system'
import { dryRunDoctype } from '@/lib/api/system'
import type { Constraint, DocConstraint, DocType, Field, PublicAccess, PublicFilter } from '@/types/undakit'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Switch } from '@/components/ui/switch'
import { Separator } from '@/components/ui/separator'
import { Skeleton } from '@/components/ui/skeleton'
import { Textarea } from '@/components/ui/textarea'
import { ArrowLeft, Plus, ChevronDown, ChevronRight, Trash2, Save, Layers3 } from 'lucide-react'
import { YamlPanel } from '@/components/forms/YamlPanel'
import { LispAutocomplete } from '@/components/forms/LispAutocomplete'
import { Badge } from '@/components/ui/badge'
import { FieldLabelWithHelp, HelpTooltip } from '@/components/ui/help-tooltip'
import { cn } from '@/lib/utils'
import { createStandardPageManifest, pageManifestConfigView, STANDARD_PAGE_KINDS, type StandardPageKind } from '@/manifest/runtime/standard-pages'
import { buildGenericEditorDraft, genericEditorDefaults, validateWizardDoctype, titleCase, slugField, type DraftIssue } from './editor-helpers'
import { SelectField as FrankenSelectField } from '@/components/views/StudioPrimitives'
import { DocTypeContext } from '@/components/doctype/DocTypeContext'
import { humanizeIdentifier } from '@/components/layout/module-navigation'
import { Accordion } from '@/components/ui/accordion'

// --- Field type groups ---
const FIELD_TYPE_GROUPS: { label: string; types: string[] }[] = [
  { label: 'Text', types: ['Data', 'Text', 'Text Editor', 'Password', 'JSON'] },
  { label: 'Numbers', types: ['Int', 'Float', 'Currency', 'Percent'] },
  { label: 'Date & Time', types: ['Date', 'Time', 'Datetime'] },
  { label: 'Selection', types: ['Select', 'Check'] },
  { label: 'Relations', types: ['User', 'Link', 'Dynamic Link', 'Table'] },
  { label: 'Files', types: ['Attach', 'Attach Image', 'Attach Audio'] },
  { label: 'Layout', types: ['Section Break', 'Column Break', 'Heading'] },
]

const EMPTY_FIELD: Field = {
  fieldname: '',
  fieldtype: 'Data' as any,
  label: '',
  options: '',
  reqd: false,
  unique: false,
  default: '',
  hidden: false,
  read_only: false,
  bold: false,
  in_list_view: false,
  in_standard_filter: false,
  search_index: false,
  description: '',
  depends_on: '',
  mandatory_depends_on: '',
  constraints: null,
  renamed_from: '',
  linked_field: '',
  computed: '',
  dependency_scope: '',
  accept: '',
}

const EMPTY_PUBLIC_ACCESS = {
  enabled: false,
  list: false,
  read: false,
  fields: [] as string[],
  filters: [] as Array<{ field: string; op: string; value: any }>,
  sort_field: '',
  sort_order: 'DESC',
  max_limit: 50,
  cache_max_age: 60,
}

const PUBLIC_VISIBILITY_FIELDNAME = 'is_public'
const PUBLIC_VISIBILITY_FILTER: PublicFilter = {
  field: PUBLIC_VISIBILITY_FIELDNAME,
  op: 'equals',
  value: true,
}

const EMPTY_DOC_CONSTRAINT = {
  type: 'Predicate',
  description: '',
  predicate: '',
  condition: '',
  message: '',
  require_fields: [] as string[],
  field: '',
  group_by: [] as string[],
  lhs: '',
  operator: '',
  rhs: '',
  fields: [] as string[],
  status_field: '',
  status_values: [] as string[],
  immutable_fields: [] as string[],
  constraints: [] as Array<{ type: string; value?: any; values?: string[]; pattern?: string; message: string; condition?: string; scope?: string }>,
}

const EMPTY_DOCTYPE: DocType = {
  name: '',
  resource_name: '',
  module: '',
  is_submittable: false,
  is_child_table: false,
  is_single: false,
  track_changes: false,
  title_field: 'title',
  search_fields: 'title',
  sort_field: 'modified',
  sort_order: 'DESC',
  description: '',
  fields: [
    { ...EMPTY_FIELD, fieldname: 'title', fieldtype: 'Data', label: 'Title', reqd: true, in_list_view: true, search_index: true },
  ],
  doc_constraints: [],
  public_access: { ...EMPTY_PUBLIC_ACCESS },
}

const WIZARD_STEPS = ['Name', 'Fields', 'Options', 'Screens', 'Review'] as const
type WizardStep = typeof WIZARD_STEPS[number]
type AssistantDraft = {
  reply: string
  fields: Array<[string, Field['fieldtype']]>
  screens: StandardPageKind[]
}

type StarterField = Pick<Field, 'label' | 'fieldtype'> & Partial<Pick<Field, 'reqd' | 'in_list_view' | 'search_index' | 'options' | 'default' | 'description'>>
type StarterChildTable = { name: string; description: string; fields: StarterField[] }

const STARTER_TEMPLATES: Array<{ label: string; description: string; fields: StarterField[]; childTables?: StarterChildTable[] }> = [
  {
    label: 'Basic record',
    description: 'A title, status, and notes.',
    fields: [{ label: 'Title', fieldtype: 'Data' }, { label: 'Status', fieldtype: 'Select' }, { label: 'Notes', fieldtype: 'Text' }],
  },
  {
    label: 'Service request',
    description: 'Subject, requester, description, priority, status, and due date.',
    fields: [
      { label: 'Subject', fieldtype: 'Data', reqd: true, in_list_view: true, search_index: true },
      { label: 'Requester', fieldtype: 'User', reqd: true, in_list_view: true, search_index: false },
      { label: 'Description', fieldtype: 'Text', reqd: true, in_list_view: false, search_index: false },
      { label: 'Priority', fieldtype: 'Select', options: 'Low\nNormal\nUrgent', default: 'Normal', reqd: true, in_list_view: true, search_index: false },
      { label: 'Status', fieldtype: 'Select', options: 'Submitted\nIn Progress\nWaiting\nCompleted\nClosed', default: 'Submitted', reqd: true, in_list_view: true, search_index: false },
      { label: 'Due date', fieldtype: 'Date', in_list_view: false, search_index: false },
      { label: 'Request items', fieldtype: 'Table', options: 'Request Item', description: 'Items or resources needed to complete this request.', in_list_view: false, search_index: false },
    ],
    childTables: [{
      name: 'Request Item',
      description: 'An item requested as part of a Service Request.',
      fields: [
        { label: 'Item', fieldtype: 'Data', reqd: true, in_list_view: true, search_index: true },
        { label: 'Description', fieldtype: 'Data', in_list_view: false, search_index: false },
        { label: 'Quantity', fieldtype: 'Float', default: '1', reqd: true, in_list_view: true, search_index: false },
      ],
    }],
  },
  {
    label: 'Task tracker',
    description: 'Owner, priority, due date, and progress.',
    fields: [{ label: 'Subject', fieldtype: 'Data' }, { label: 'Owner', fieldtype: 'Link' }, { label: 'Priority', fieldtype: 'Select' }, { label: 'Due date', fieldtype: 'Date' }, { label: 'Done', fieldtype: 'Check' }],
  },
]

export default function AdminDoctypeEditorPage() {
  const navigate = useNavigate()
  const routerState = useRouterState()
  // Determine if editing from the URL path: .../doctypes/<name> vs .../doctypes/new
  const pathParts = routerState.location.pathname.replace(/\/$/, '').split('/')
  const lastSegment = pathParts[pathParts.length - 1]
  const isEdit = lastSegment !== 'new' && lastSegment !== 'doctypes'
  const doctypeName = isEdit ? decodeURIComponent(lastSegment) : undefined

  const [form, setForm] = useState<DocType>(EMPTY_DOCTYPE)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [draftSaveUncertain, setDraftSaveUncertain] = useState(false)
  const [expandedField, setExpandedField] = useState<number | null>(0)
  const [loadingEdit, setLoadingEdit] = useState(isEdit)
  const [loadedBaseConfigVersionId, setLoadedBaseConfigVersionId] = useState<string | null>(null)
  const [currentStatus, setCurrentStatus] = useState<string | null>(null)
  const [wizardStep, setWizardStep] = useState<WizardStep>('Name')
  const [selectedScreens, setSelectedScreens] = useState<StandardPageKind[]>(['table', 'form'])
  const [relatedDoctypes, setRelatedDoctypes] = useState<DocType[]>([])
  const [preflight, setPreflight] = useState<{
    status: 'idle' | 'loading' | 'ready' | 'error'
    result?: Awaited<ReturnType<typeof dryRunDoctype>>
    message?: string
  }>({ status: 'idle' })

  // For edit mode, load from the doctypes list.
  const { data: doctypes } = useQuery({
    queryKey: doctypesQueryKey(),
    queryFn: fetchDoctypes,
    enabled: true,
    staleTime: 5 * 60_000,
  })

  // Populate form when doctypes load in edit mode.
  useEffect(() => {
    if (isEdit && doctypes && loadingEdit) {
      const existing = doctypes.find((d: DocType) => d.name === doctypeName)
      if (existing) {
        setForm(JSON.parse(JSON.stringify(existing)))
        setCurrentStatus(existing.status || null)
        setLoadingEdit(false)
      }
    }
  }, [isEdit, doctypes, doctypeName, loadingEdit])

  useEffect(() => {
    if (!isEdit) return
    let current = true
    void fetchConfigHeadSnapshot().then((head) => {
      if (current && head.status === 'Active') setLoadedBaseConfigVersionId(head.version_id)
    }).catch(() => undefined)
    return () => { current = false }
  }, [isEdit])

  const updateField = useCallback((index: number, updates: Partial<Field>) => {
    setForm((prev) => updateDoctypeField(prev, index, updates))
  }, [])

  const addField = useCallback(() => {
    setForm((prev) => ({
      ...prev,
      fields: [...prev.fields, { ...EMPTY_FIELD }],
    }))
    setExpandedField(form.fields.length)
  }, [form.fields.length])

  const removeField = useCallback((index: number) => {
    setForm((prev) => removeDoctypeField(prev, index))
    setExpandedField(null)
  }, [])

  const moveField = useCallback((index: number, direction: -1 | 1) => {
    setForm((prev) => {
      const fields = [...prev.fields]
      const target = index + direction
      if (target < 0 || target >= fields.length) return prev
      ;[fields[index], fields[target]] = [fields[target], fields[index]]
      return { ...prev, fields }
    })
    setExpandedField(null)
  }, [])

  const queryClient = useQueryClient()

  const handleSave = async (activate: boolean) => {
    setSaving(true)
    setError(null)
    let draftRequestStarted = false
    try {
      if (activate) {
        const preview = await dryRunDoctype(normalizeDoctypeForSave(form))
        setPreflight({ status: 'ready', result: preview })
        if (preview.blocked.length > 0) {
          setError(formatPreviewBlockers(preview.blocked))
          return
        }
      }

      const normalized = normalizeDoctypeForSave(form)
      if (isEdit) {
        if (activate) {
          await updateDoctype(doctypeName!, normalized, true)
        } else {
          let draftVersionId: string | undefined
          try {
            const head = await fetchConfigHeadSnapshot()
            if (head.status === 'Draft') {
              draftVersionId = head.version_id
            } else if (loadedBaseConfigVersionId && loadedBaseConfigVersionId !== head.version_id) {
              throw new Error('The active configuration changed while this DocType was open. Reload it before saving your draft.')
            }
          } catch (cause) {
            if (!(cause instanceof UndakitApiError && cause.status === 404)) throw cause
          }
          draftRequestStarted = true
          await saveUpdatedDoctypeDraft(normalized, draftVersionId, draftVersionId ? undefined : loadedBaseConfigVersionId ?? undefined)
        }
      } else {
        await createDoctype(normalized, activate)
      }
      // Invalidate caches so the new/updated doctype appears immediately
      // in the admin list, sidebar navigation, and dashboard.
      queryClient.invalidateQueries({ queryKey: doctypesQueryKey() })
      queryClient.invalidateQueries({ queryKey: ['navigation'] })
      if (isEdit && !activate) queryClient.invalidateQueries({ queryKey: ['admin', 'config-head-snapshot'] })
      navigate({ to: isEdit && !activate ? '/workspace/admin/versions' : '/workspace/admin/doctypes' })
    } catch (e) {
      if (isEdit && !activate && draftRequestStarted && (!(e instanceof UndakitApiError) || e.status >= 500)) {
        setDraftSaveUncertain(true)
      }
      setError((e as Error).message)
    } finally {
      setSaving(false)
    }
  }

  const handleWizardCreate = async () => {
    if (draftSaveUncertain) return
    const validation = validateWizardConfiguration(form, relatedDoctypes, doctypes ?? [])
    if (validation.length > 0) {
      setError(validation.map((issue) => issue.message).join(' '))
      return
    }

    setSaving(true)
    setError(null)
    setDraftSaveUncertain(false)
    try {
      const normalized = normalizeWizardDoctype(form)
      const manifests = selectedScreens.map((screen) => createStandardPageManifest(normalized, screen))
      await saveDoctypeAndScreensDraft(normalized, manifests.map(pageManifestConfigView), undefined, relatedDoctypes)

      await queryClient.invalidateQueries({ queryKey: ['admin', 'config-head-snapshot'] })
      navigate({ to: '/workspace/admin/versions' })
    } catch (e) {
      if (!(e instanceof UndakitApiError) || e.status >= 500) setDraftSaveUncertain(true)
      setError((e as Error).message)
    } finally {
      setSaving(false)
    }
  }

  if (isEdit && loadingEdit) {
    return (
      <div className="p-8 space-y-4">
        <Skeleton className="h-8 w-64" />
        <Skeleton className="h-96 w-full" />
      </div>
    )
  }

  if (!isEdit) {
    return (
      <DoctypeCreationWizard
        form={form}
        setForm={setForm}
        step={wizardStep}
        setStep={setWizardStep}
        expandedField={expandedField}
        setExpandedField={setExpandedField}
        selectedScreens={selectedScreens}
        setSelectedScreens={setSelectedScreens}
        relatedDoctypes={relatedDoctypes}
        setRelatedDoctypes={setRelatedDoctypes}
        doctypes={doctypes ?? []}
        error={error}
        draftSaveUncertain={draftSaveUncertain}
        saving={saving}
        issues={validateWizardConfiguration(form, relatedDoctypes, doctypes ?? [])}
        onCancel={() => navigate({ to: '/workspace/admin/doctypes' })}
        onCreate={handleWizardCreate}
        onAddChildTable={() => {
          const baseName = titleCase(`${form.name || 'New'} Item`)
          const existingNames = new Set([...(doctypes ?? []).map((doctype) => doctype.name), ...relatedDoctypes.map((doctype) => doctype.name)].map((name) => name.toLowerCase()))
          let childName = baseName
          let suffix = 2
          while (existingNames.has(childName.toLowerCase())) {
            childName = `${baseName} ${suffix}`
            suffix += 1
          }
          const existingFieldNames = new Set(form.fields.map((field, index) => slugField(field.fieldname || field.label || `field_${index + 1}`)))
          let fieldLabel = 'Items'
          let fieldSuffix = 2
          while (existingFieldNames.has(slugField(fieldLabel))) {
            fieldLabel = `Items ${fieldSuffix}`
            fieldSuffix += 1
          }
          const rowType: DocType = {
            ...EMPTY_DOCTYPE,
            name: childName,
            resource_name: slugField(childName),
            module: form.module,
            is_child_table: true,
            title_field: 'item',
            search_fields: 'item',
            description: `A row in ${form.name || 'this record'}.`,
            fields: [createWizardField('Item')],
          }
          const tableField = { ...createWizardField(fieldLabel, 'Table'), options: childName }
          setRelatedDoctypes((previous) => [...previous, rowType])
          setForm((previous) => ({ ...previous, fields: [...previous.fields, tableField] }))
          setExpandedField(form.fields.length)
          setWizardStep('Fields')
        }}
        onTemplateError={setError}
        onFieldChange={updateField}
        onFieldRemove={removeField}
        onFieldMove={moveField}
      />
    )
  }

  return (
    <div className="undakit-settings-workbench flex flex-col overflow-hidden">
      {/* Header */}
      <div className="flex items-center justify-between px-3 sm:px-6 py-3 border-b shrink-0 gap-2">
        <div className="flex items-center gap-2 sm:gap-4 min-w-0">
            <Button variant="ghost" size="icon" className="h-8 w-8 shrink-0" aria-label="Back to DocTypes" title="Back to DocTypes" onClick={() => navigate({ to: '/workspace/admin/doctypes' })}>
            <ArrowLeft className="h-4 w-4" />
          </Button>
          <h1 className="text-base sm:text-2xl font-bold tracking-tight truncate">
            {isEdit && doctypeName ? humanizeIdentifier(doctypeName) : 'New table'}
          </h1>
          {currentStatus && (
            currentStatus === 'Active' ? (
              <Badge variant="default" className="bg-green-600 hover:bg-green-600 shrink-0">Active</Badge>
            ) : (
              <Badge variant="secondary" className="bg-amber-100 text-amber-800 hover:bg-amber-100 shrink-0">Draft</Badge>
            )
          )}
        </div>
        <div className="flex gap-1 sm:gap-2 shrink-0">
          <Button variant="outline" size="sm" className="text-xs sm:text-sm h-8" onClick={() => handleSave(false)} disabled={saving || draftSaveUncertain}>
            Save draft for review
          </Button>
          <Button size="sm" className="text-xs sm:text-sm h-8" onClick={() => handleSave(true)} disabled={saving || draftSaveUncertain}>
            <Save className="h-3.5 w-3.5 sm:mr-1" />
            <span className="hidden sm:inline">{currentStatus === 'Active' ? 'Save & Migrate' : 'Save & Activate'}</span>
          </Button>
        </div>
      </div>

      <div className="mx-4 mt-2 space-y-2">
        {draftSaveUncertain && (
          <p className="rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900" role="status">
            The save result is unclear. Check <Link className="font-medium underline underline-offset-2" to="/workspace/admin/versions">Configuration versions</Link> before trying again.
          </p>
        )}
        {error && (
          <div className="p-3 border border-destructive/50 bg-destructive/10 rounded-lg text-sm text-destructive">
            {error}
          </div>
        )}
        {preflight.status === 'ready' && preflight.result && (
          <PreflightSummary preview={preflight.result} />
        )}
      </div>

      {isEdit && doctypeName && (
        <Accordion summary="View DocType context" className="mx-4 mt-2 rounded-lg border bg-card px-4">
          <div className="pb-2">
            <DocTypeContext doctype={doctypeName} />
          </div>
        </Accordion>
      )}

      <div className="flex-1 overflow-y-auto">
      <div className="mx-auto w-full max-w-5xl p-4 sm:p-6 lg:p-8 space-y-6 sm:space-y-8">
        <nav aria-label="Record type settings" className="sticky top-0 z-10 -mx-4 -mt-4 flex gap-1 overflow-x-auto border-b bg-background/95 px-4 py-2 backdrop-blur sm:-mx-6 sm:-mt-6 sm:px-6 lg:-mx-8 lg:-mt-8 lg:px-8">
          {[
            ['doctype-details', 'Details'],
            ['doctype-fields', 'Fields'],
            ['doctype-access', 'Access & behavior'],
            ['doctype-rules', 'Rules'],
            ['doctype-yaml', 'YAML'],
          ].map(([id, label]) => (
            <button
              key={id}
              type="button"
              className="shrink-0 rounded-md px-3 py-2 text-sm text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              onClick={() => jumpToEditorSection(id)}
            >
              {label}
            </button>
          ))}
        </nav>
        {/* Doctype Properties */}
        <section id="doctype-details" className="scroll-mt-16">
          <h2 className="text-lg font-semibold mb-1">Name and details</h2>
          <p className="text-sm text-muted-foreground mb-4">Set the name and the columns people use to identify and find records.</p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <Label htmlFor="name">Table name *</Label>
              <Input
                id="name"
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                placeholder="Workspace Record"
                disabled={isEdit}
              />
            </div>
            <div>
              <Label htmlFor="module">Area *</Label>
              <Input
                id="module"
                value={form.module}
                onChange={(e) => setForm({ ...form, module: e.target.value })}
                placeholder="Billing"
              />
            </div>
            <div>
              <Label htmlFor="title_field">Primary column</Label>
              <Input
                id="title_field"
                value={form.title_field}
                onChange={(e) => setForm({ ...form, title_field: e.target.value })}
              />
            </div>
            <div>
              <Label htmlFor="search_fields">Search these columns</Label>
              <Input
                id="search_fields"
                value={form.search_fields}
                onChange={(e) => setForm({ ...form, search_fields: e.target.value })}
                placeholder="name, email"
              />
            </div>
            <div>
              <Label htmlFor="sort_field">Default sort column</Label>
              <Input
                id="sort_field"
                value={form.sort_field}
                onChange={(e) => setForm({ ...form, sort_field: e.target.value })}
              />
            </div>
            <div>
              <Label htmlFor="sort_order">Sort direction</Label>
              <SelectField value={form.sort_order} onChange={(event) => { const v = event.target.value; setForm({ ...form, sort_order: v || 'DESC' }); }}>
                <option value="ASC">ASC</option>
                <option value="DESC">DESC</option>
              </SelectField>
            </div>
          </div>
        </section>

        <Accordion summary="Access and record behavior" className="rounded-lg border bg-card px-4">
          <div id="doctype-access" className="scroll-mt-16">
          <div className="space-y-6 pb-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
            <label className="flex items-center gap-2 text-sm">
              <Switch checked={form.is_submittable} onCheckedChange={(v) => setForm({ ...form, is_submittable: v })} />
              <span className="truncate">Needs approval</span>
            </label>
            <label className="flex items-center gap-2 text-sm">
              <Switch checked={form.is_child_table} onCheckedChange={(v) => setForm({ ...form, is_child_table: v })} />
              <span className="truncate">Belongs inside another record</span>
            </label>
            <label className="flex items-center gap-2 text-sm">
              <Switch checked={form.is_single} onCheckedChange={(v) => setForm({ ...form, is_single: v })} />
              <span className="truncate">Only one record</span>
            </label>
            <label className="flex items-center gap-2 text-sm">
              <Switch checked={form.track_changes} onCheckedChange={(v) => setForm({ ...form, track_changes: v })} />
              <span className="truncate">Keep change history</span>
            </label>
          </div>
          <PublicAccessEditor form={form} setForm={setForm} />
          </div>
          </div>
        </Accordion>

        {/* Fields */}
        <section id="doctype-fields" className="scroll-mt-16">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-lg font-semibold">Fields</h2>
            <Button variant="outline" size="sm" onClick={addField}>
              <Plus className="h-4 w-4 mr-1" /> Add Field
            </Button>
          </div>
          <p className="text-sm text-muted-foreground mb-3">Give each field a clear label. Undakit keeps the generated field key in sync until you customize it.</p>

          <div className="space-y-1">
            {form.fields.map((field, index) => (
              <FieldRow
                key={index}
                field={field}
                expanded={expandedField === index}
                onToggle={() => setExpandedField(expandedField === index ? null : index)}
                onChange={(updates) => updateField(index, updates)}
                onRemove={() => removeField(index)}
                onMoveUp={() => moveField(index, -1)}
                onMoveDown={() => moveField(index, 1)}
                canMoveUp={index > 0}
                canMoveDown={index < form.fields.length - 1}
                allDoctypes={doctypes?.map((d: DocType) => d.name) || []}
              />
            ))}
          </div>
        </section>

        <Separator />

        <Accordion summary="Checks and rules" className="rounded-lg border bg-card px-4">
        <section id="doctype-rules" className="scroll-mt-16">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-lg font-semibold">Checks and rules</h2>
            <Button variant="outline" size="sm" onClick={() => {
              setForm({
                ...form,
                doc_constraints: [...(form.doc_constraints || []), { type: 'Predicate', predicate: '', condition: '', message: '' }]
              })
            }}>
              <Plus className="h-4 w-4 mr-1" /> Add Constraint
            </Button>
          </div>
          {(form.doc_constraints || []).length === 0 && (
            <p className="text-sm text-muted-foreground italic">No rules added yet.</p>
          )}
          {(form.doc_constraints || []).map((c, ci) => (
            <div key={ci} className="border rounded-lg p-3 mb-2">
              <div className="grid grid-cols-12 gap-2 items-start">
                <div className="col-span-3">
                      <Label className="text-xs">Rule type</Label>
                  <FrankenSelectField
                    className="w-full h-9 rounded-md border bg-background px-2 text-sm"
                    value={c.type}
                    onChange={(e) => {
                      const updated = [...(form.doc_constraints || [])]
                      updated[ci] = { ...updated[ci], type: e.target.value }
                      setForm({ ...form, doc_constraints: updated })
                    }}
                  >
                    <option value="Predicate">Predicate</option>
                    <option value="max">max</option>
                    <option value="min">min</option>
                    <option value="max_length">max_length</option>
                    <option value="min_length">min_length</option>
                    <option value="regex">regex</option>
                    <option value="one_of">one_of</option>
                    <option value="not_one_of">not_one_of</option>
                    <option value="min_date">min_date</option>
                    <option value="max_date">max_date</option>
                  </FrankenSelectField>
                </div>

                {c.type === 'Predicate' ? (
                  <>
                    <div className="col-span-4">
                      <Label className="text-xs">Rule expression</Label>
                      <LispAutocomplete
                        className="h-9 text-sm font-mono"
                        value={c.predicate || ''}
                        onChange={(val) => {
                          const updated = [...(form.doc_constraints || [])]
                          updated[ci] = { ...updated[ci], predicate: val }
                          setForm({ ...form, doc_constraints: updated })
                        }}
                        placeholder="(> end_date start_date)"
                        fieldNames={form.fields?.map((f: any) => f.fieldname) || []}
                      />
                    </div>
                    <div className="col-span-4">
                      <Label className="text-xs">Apply only when</Label>
                      <LispAutocomplete
                        className="h-9 text-sm font-mono"
                        value={c.condition || ''}
                        onChange={(val) => {
                          const updated = [...(form.doc_constraints || [])]
                          updated[ci] = { ...updated[ci], condition: val }
                          setForm({ ...form, doc_constraints: updated })
                        }}
                        placeholder='doc.type == "wholesale"'
                        fieldNames={form.fields?.map((f: any) => f.fieldname) || []}
                      />
                    </div>
                    <div className="col-span-1 flex items-end pb-1">
                      <Button
                        variant="ghost" size="sm"
                        className="h-9 text-destructive w-full"
                        onClick={() => {
                          const updated = (form.doc_constraints || []).filter((_, i) => i !== ci)
                          setForm({ ...form, doc_constraints: updated.length > 0 ? updated : undefined })
                        }}
                      >✕</Button>
                    </div>
                  </>
                ) : (
                  <>
                    <div className="col-span-3">
                      <Label className="text-xs">Rule value</Label>
                      <Input
                        className="h-9 text-sm"
                        value={c.value != null ? String(c.value) : ''}
                        onChange={(e) => {
                          const v = e.target.value
                          const num = Number(v)
                          const updated = [...(form.doc_constraints || [])]
                          updated[ci] = { ...updated[ci], value: isNaN(num) ? v : num }
                          setForm({ ...form, doc_constraints: updated })
                        }}
                        placeholder="value"
                      />
                    </div>
                    <div className="col-span-5">
                      <Label className="text-xs">User-facing message</Label>
                      <Input
                        className="h-9 text-sm"
                        value={c.message || ''}
                        onChange={(e) => {
                          const updated = [...(form.doc_constraints || [])]
                          updated[ci] = { ...updated[ci], message: e.target.value }
                          setForm({ ...form, doc_constraints: updated })
                        }}
                        placeholder="Error message"
                      />
                    </div>
                    <div className="col-span-1 flex items-end pb-1">
                      <Button
                        variant="ghost" size="sm"
                        className="h-9 text-destructive w-full"
                        onClick={() => {
                          const updated = (form.doc_constraints || []).filter((_, i) => i !== ci)
                          setForm({ ...form, doc_constraints: updated.length > 0 ? updated : undefined })
                        }}
                      >✕</Button>
                    </div>
                  </>
                )}
              </div>

              {c.type === 'Predicate' && (
                <div className="mt-2">
                  <Label className="text-xs">User-facing message</Label>
                  <Input
                    className="h-9 text-sm"
                    value={c.message || ''}
                    onChange={(e) => {
                      const updated = [...(form.doc_constraints || [])]
                      updated[ci] = { ...updated[ci], message: e.target.value }
                      setForm({ ...form, doc_constraints: updated })
                    }}
                    placeholder="End date must be after start date"
                  />
                </div>
              )}
            </div>
          ))}
        </section>
        </Accordion>

        <Accordion summary="Edit as YAML" className="rounded-lg border bg-card px-4">
          <div id="doctype-yaml" className="h-[32rem] scroll-mt-16 overflow-hidden pb-4">
            <YamlPanel form={form} onApply={(parsed) => setForm({ ...form, ...parsed })} />
          </div>
        </Accordion>
      </div>
    </div>
    </div>
  )
}

function DoctypeCreationWizard({
  form,
  setForm,
  step,
  setStep,
  expandedField,
  setExpandedField,
  selectedScreens,
  setSelectedScreens,
  relatedDoctypes,
  setRelatedDoctypes,
  doctypes,
  error,
  draftSaveUncertain,
  issues,
  saving,
  onCancel,
  onCreate,
  onAddChildTable,
  onTemplateError,
  onFieldChange,
  onFieldRemove,
  onFieldMove,
}: {
  form: DocType
  setForm: (value: DocType | ((previous: DocType) => DocType)) => void
  step: WizardStep
  setStep: (step: WizardStep) => void
  expandedField: number | null
  setExpandedField: (value: number | null) => void
  selectedScreens: StandardPageKind[]
  setSelectedScreens: (screens: StandardPageKind[]) => void
  relatedDoctypes: DocType[]
  setRelatedDoctypes: Dispatch<SetStateAction<DocType[]>>
  doctypes: DocType[]
  error: string | null
  draftSaveUncertain: boolean
  issues: DraftIssue[]
  saving: boolean
  onCancel: () => void
  onCreate: () => void
  onAddChildTable: () => void
  onTemplateError: (message: string | null) => void
  onFieldChange: (index: number, updates: Partial<Field>) => void
  onFieldRemove: (index: number) => void
  onFieldMove: (index: number, direction: -1 | 1) => void
}) {
  const [expandedChildField, setExpandedChildField] = useState<string | null>(null)
  const [continueAttempted, setContinueAttempted] = useState(false)
  const stepIndex = WIZARD_STEPS.indexOf(step)
  const progress = Math.round(((stepIndex + 1) / WIZARD_STEPS.length) * 100)
  const childTableCount = form.fields.filter((field) => field.fieldtype === 'Table').length
  const stepIssue = validateWizardStep(form, step)
  const canContinue = !stepIssue
  const stepTitle: Record<WizardStep, string> = {
    Name: 'Start with the essentials',
    Fields: 'Choose what to keep track of',
    Options: 'Fine-tune behavior and access',
    Screens: 'Choose the screens',
    Review: 'Review',
  }

  const goNext = () => {
    if (!canContinue) {
      setContinueAttempted(true)
      return
    }
    setContinueAttempted(false)
    setStep(WIZARD_STEPS[Math.min(stepIndex + 1, WIZARD_STEPS.length - 1)])
  }

  return (
    <div className="undakit-settings-workbench undakit-settings-workbench--minimum bg-muted/20">
      <header className="border-b bg-background px-4 py-3 md:px-6">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-muted-foreground">Data objects</p>
            <h1 className="text-2xl font-semibold tracking-tight">Create a record type</h1>
          </div>
          <Button variant="ghost" onClick={onCancel}>Cancel</Button>
        </div>
      </header>

      <main className="mx-auto grid max-w-5xl gap-4 p-4 lg:grid-cols-[190px_minmax(0,1fr)] md:p-6">
        <aside className="space-y-3">
          <Card className="shadow-none">
            <CardHeader className="space-y-3 pb-2">
              <CardTitle className="text-sm">Step {stepIndex + 1} of {WIZARD_STEPS.length}</CardTitle>
              <div className="h-1.5 rounded-full bg-muted">
                <div className="h-full rounded-full bg-foreground transition-all" style={{ width: `${progress}%` }} />
              </div>
            </CardHeader>
            <CardContent className="space-y-1.5">
              {WIZARD_STEPS.map((entry, index) => (
                <button
                  key={entry}
                  type="button"
                  className={cn(
                    'flex w-full items-center gap-3 rounded-md px-2.5 py-2 text-left text-sm transition-colors',
                    entry === step ? 'bg-foreground text-background' : 'text-muted-foreground hover:bg-muted hover:text-foreground',
                    index > stepIndex + 1 && 'opacity-50',
                  )}
                  disabled={index > stepIndex + 1 || (index === stepIndex + 1 && !canContinue)}
                  onClick={() => setStep(entry)}
                >
                  <span className={cn(
                    'flex h-5 w-5 items-center justify-center rounded-full border text-[11px] font-semibold',
                    entry === step ? 'border-background/40 bg-background text-foreground' : index < stepIndex ? 'border-foreground bg-foreground text-background' : 'bg-background',
                  )}>
                    {index + 1}
                  </span>
                  <span>{entry}</span>
                </button>
              ))}
            </CardContent>
          </Card>
        </aside>

        <section className="space-y-4">
          {(error || (step === 'Review' && issues.length > 0)) && (
            <div className="space-y-2 rounded-lg border border-amber-500/30 bg-amber-50 p-3 text-sm text-amber-950">
              {error && <p className="text-destructive">{error}</p>}
              {step === 'Review' && issues.length > 0 && (
                <ul className="space-y-1">
                  {issues.map((issue, index) => (
                    <li key={`${issue.field ?? 'general'}-${index}`}>- {issue.message}</li>
                  ))}
                </ul>
              )}
            </div>
          )}
          {continueAttempted && stepIssue && (
            <p role="alert" className="rounded-lg border border-amber-500/30 bg-amber-50 p-3 text-sm text-amber-950">
              {stepIssue}
            </p>
          )}
          {draftSaveUncertain && (
            <p className="rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900" role="status">
              The save result is unclear. Check <Link className="font-medium underline underline-offset-2" to="/workspace/admin/versions">Configuration versions</Link> before trying again.
            </p>
          )}

          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-lg font-semibold tracking-tight">{stepTitle[step]}</h2>
              <p className="text-sm text-muted-foreground">{form.name || 'Untitled object'}</p>
            </div>
            <div className="flex flex-wrap gap-2">
              <Badge variant="outline">{form.fields.filter((field) => field.fieldname).length} fields</Badge>
              <Badge variant="outline">{childTableCount} child table{childTableCount === 1 ? '' : 's'}</Badge>
              <Badge variant="outline">{selectedScreens.length} screens</Badge>
            </div>
          </div>

          <WizardAssistantPanel
            form={form}
            setForm={setForm}
            setSelectedScreens={setSelectedScreens}
            setStep={setStep}
          />

          {step === 'Name' && (
            <Card className="shadow-none">
              <CardHeader className="pb-2">
                <CardTitle className="flex items-center gap-2">
                  Give this record type a name
                  <HelpTooltip label="Basics help">Use the name your team knows. Undakit creates the technical name for you.</HelpTooltip>
                </CardTitle>
              </CardHeader>
              <CardContent className="grid gap-3 md:grid-cols-2">
                <div className="space-y-1.5">
                  <FieldLabelWithHelp label="Name *" help="Use the name your team uses for this kind of record, such as Service Request." />
                  <Input
                    value={form.name}
                    onChange={(event) => setForm((previous) => ({
                      ...previous,
                      name: event.target.value,
                    }))}
                    placeholder="Workspace Record"
                    autoFocus
                  />
                </div>
                <div className="space-y-1.5">
                  <FieldLabelWithHelp label="Workspace area *" help="Groups related records and screens together." />
                  <Input
                    value={form.module}
                    onChange={(event) => setForm((previous) => ({ ...previous, module: event.target.value }))}
                    placeholder="Workspace"
                  />
                </div>
                <div className="space-y-1.5 md:col-span-2">
                  <FieldLabelWithHelp label="What is it for?" help="A short note helps other workspace admins understand when to use this record type." />
                  <Input
                    value={form.description}
                    onChange={(event) => setForm((previous) => ({ ...previous, description: event.target.value }))}
                    placeholder="Tracks visits, outcomes, and next actions."
                  />
                </div>
                <p className="text-sm text-muted-foreground md:col-span-2">Next, add the information your team needs on each record. You can adjust advanced storage and access settings later.</p>
              </CardContent>
            </Card>
          )}

          {step === 'Fields' && (
            <Card className="shadow-none">
              <CardHeader className="pb-2">
                <CardTitle className="flex items-center gap-2">
                  Add the information your team needs
                  <HelpTooltip label="Fields help">Start with a label and field type. Open a field to set common options; advanced behavior stays available in its settings.</HelpTooltip>
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                <div className="rounded-lg border bg-muted/20 p-3">
                  <p className="text-sm font-medium">Start from a common pattern</p>
                  <p className="mt-1 text-xs text-muted-foreground">These add editable fields; you can change or remove any of them.</p>
                <div className="mt-3 grid gap-2 md:grid-cols-3">
                  {STARTER_TEMPLATES.map((template) => (
                    <button
                      key={template.label}
                      type="button"
                      className="rounded-lg border bg-muted/20 p-3 text-left transition-colors hover:border-foreground hover:bg-muted/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                      onClick={() => {
                        const conflict = template.childTables?.find((table) => doctypes.some((doctype) => doctype.name.toLowerCase() === table.name.toLowerCase()))
                        if (conflict) {
                          onTemplateError(`A record type named ${conflict.name} already exists. Rename it before using this child table pattern.`)
                          return
                        }
                        onTemplateError(null)
                        setForm((previous) => applyStarterTemplate(previous, template.fields))
                        setExpandedField(0)
                        setRelatedDoctypes(buildStarterChildDoctypes(template.childTables ?? [], form.module, doctypes))
                      }}
                    >
                      <p className="text-sm font-medium">{template.label}</p>
                      <p className="mt-1 text-xs text-muted-foreground">{template.description}</p>
                    </button>
                  ))}
                </div>
                </div>
                <div className="space-y-2">
                  {form.fields.map((field, index) => (
                    <FieldRow
                      key={index}
                      field={field}
                      expanded={expandedField === index}
                      onToggle={() => setExpandedField(expandedField === index ? null : index)}
                      onChange={(patch) => onFieldChange(index, patch)}
                      onRemove={() => onFieldRemove(index)}
                      onMoveUp={() => onFieldMove(index, -1)}
                      onMoveDown={() => onFieldMove(index, 1)}
                      canMoveUp={index > 0}
                      canMoveDown={index < form.fields.length - 1}
                      allDoctypes={doctypes.map((doctype) => doctype.name)}
                    />
                  ))}
                </div>
                {relatedDoctypes.map((child, childIndex) => (
                  <details key={child.name} open={childIndex === 0} className="group rounded-lg border bg-background">
                    <summary className="flex cursor-pointer list-none items-center gap-3 rounded-lg px-3 py-3 hover:bg-muted/30 [&::-webkit-details-marker]:hidden">
                      <Layers3 className="h-4 w-4 shrink-0 text-muted-foreground" />
                      <span className="min-w-0 flex-1">
                        <span className="block text-sm font-medium">{child.name}</span>
                        <span className="mt-0.5 block text-xs text-muted-foreground">Child rows · {child.fields.length} column{child.fields.length === 1 ? '' : 's'} · saved with this record type</span>
                      </span>
                      <ChevronDown className="h-4 w-4 shrink-0 text-muted-foreground transition-transform group-open:rotate-180" />
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        className="h-8 shrink-0 text-muted-foreground hover:text-destructive"
                        aria-label={`Remove child table ${child.name}`}
                        onClick={(event) => {
                          event.preventDefault()
                          event.stopPropagation()
                          setRelatedDoctypes((previous) => previous.filter((entry) => entry.name !== child.name))
                          setForm((previous) => ({ ...previous, fields: previous.fields.filter((field) => !(field.fieldtype === 'Table' && field.options === child.name)) }))
                          setExpandedChildField(null)
                        }}
                      >
                        <Trash2 className="mr-1.5 h-3.5 w-3.5" />Remove
                      </Button>
                    </summary>
                    <div className="border-t p-3">
                    <div className="mb-3">
                      <p className="text-sm font-medium">Columns in each row</p>
                      <p className="mt-1 text-xs text-muted-foreground">These fields belong to each row in the table.</p>
                    </div>
                    <div className="space-y-2">
                      {child.fields.map((field, fieldIndex) => {
                        const fieldKey = `${child.name}:${fieldIndex}`
                        return (
                          <FieldRow
                            key={fieldKey}
                            field={field}
                            expanded={expandedChildField === fieldKey}
                            onToggle={() => setExpandedChildField(expandedChildField === fieldKey ? null : fieldKey)}
                            onChange={(patch) => setRelatedDoctypes((previous) => previous.map((entry, index) => index === childIndex ? updateDoctypeField(entry, fieldIndex, patch) : entry))}
                            onRemove={() => {
                              if (child.fields.length < 2) {
                                onTemplateError('A child row type needs at least one field.')
                                return
                              }
                              setRelatedDoctypes((previous) => previous.map((entry, index) => index === childIndex ? removeDoctypeField(entry, fieldIndex) : entry))
                              setExpandedChildField(null)
                            }}
                            onMoveUp={() => setRelatedDoctypes((previous) => previous.map((entry, index) => {
                              if (index !== childIndex || fieldIndex === 0) return entry
                              const fields = [...entry.fields]
                              ;[fields[fieldIndex - 1], fields[fieldIndex]] = [fields[fieldIndex], fields[fieldIndex - 1]]
                              return { ...entry, fields }
                            }))}
                            onMoveDown={() => setRelatedDoctypes((previous) => previous.map((entry, index) => {
                              if (index !== childIndex || fieldIndex >= entry.fields.length - 1) return entry
                              const fields = [...entry.fields]
                              ;[fields[fieldIndex], fields[fieldIndex + 1]] = [fields[fieldIndex + 1], fields[fieldIndex]]
                              return { ...entry, fields }
                            }))}
                            canMoveUp={fieldIndex > 0}
                            canMoveDown={fieldIndex < child.fields.length - 1}
                            allDoctypes={doctypes.map((doctype) => doctype.name)}
                          />
                        )
                      })}
                    </div>
                    <Button variant="outline" size="sm" className="mt-3" onClick={() => {
                      const field = createWizardField('')
                      setRelatedDoctypes((previous) => previous.map((entry, index) => index === childIndex ? { ...entry, fields: [...entry.fields, field] } : entry))
                      setExpandedChildField(`${child.name}:${child.fields.length}`)
                    }}>
                      <Plus className="mr-2 h-4 w-4" />Add row field
                    </Button>
                    </div>
                  </details>
                ))}
                <div className="flex flex-wrap gap-2">
                  <Button variant="outline" onClick={() => {
                    const nextIndex = form.fields.length
                    setForm((previous) => ({
                      ...previous,
                      fields: [...previous.fields, createWizardField('')],
                    }))
                    setExpandedField(nextIndex)
                  }}>
                    <Plus className="mr-2 h-4 w-4" />Add field
                  </Button>
                  <Button variant="outline" onClick={onAddChildTable}>
                    <Plus className="mr-2 h-4 w-4" />Add child table
                  </Button>
                </div>
              </CardContent>
            </Card>
          )}

          {step === 'Options' && (
            <div className="space-y-4">
              <Card className="shadow-none">
                <CardHeader className="pb-2"><CardTitle>Record behavior</CardTitle><CardDescription>Optional settings for how records are named, listed, and tracked.</CardDescription></CardHeader>
                <CardContent className="grid gap-3 md:grid-cols-2">
                  <div className="space-y-1.5"><FieldLabelWithHelp label="Resource name" help="API name. Leave blank to use the name above." /><Input value={form.resource_name || ''} onChange={(event) => setForm((previous) => ({ ...previous, resource_name: event.target.value }))} placeholder="service_request" /></div>
                  <div className="space-y-1.5"><FieldLabelWithHelp label="Title field" help="The field used as the main label in record lists and links." /><Input value={form.title_field} onChange={(event) => setForm((previous) => ({ ...previous, title_field: event.target.value }))} placeholder="title" /></div>
                  <div className="space-y-1.5"><FieldLabelWithHelp label="Search fields" help="Comma-separated fields included in quick search." /><Input value={form.search_fields} onChange={(event) => setForm((previous) => ({ ...previous, search_fields: event.target.value }))} placeholder="title, status" /></div>
                  <div className="grid grid-cols-2 gap-2"><div className="space-y-1.5"><FieldLabelWithHelp label="Sort field" help="Default field used in lists." /><Input value={form.sort_field} onChange={(event) => setForm((previous) => ({ ...previous, sort_field: event.target.value }))} placeholder="modified" /></div><div className="space-y-1.5"><FieldLabelWithHelp label="Sort order" help="Default list order." /><SelectField value={form.sort_order} onChange={(event) => { const value = event.target.value; setForm((previous) => ({ ...previous, sort_order: value || 'DESC' })); }}><option value="ASC">Ascending</option><option value="DESC">Descending</option></SelectField></div></div>
                  <div className="grid gap-2 sm:grid-cols-2 md:col-span-2">
                    <label className="flex items-center gap-2 rounded-lg border p-3 text-sm"><Switch checked={form.track_changes} onCheckedChange={(value) => setForm((previous) => ({ ...previous, track_changes: value }))} /><span>Keep an audit trail</span></label>
                    <label className="flex items-center gap-2 rounded-lg border p-3 text-sm"><Switch checked={form.is_submittable} onCheckedChange={(value) => setForm((previous) => ({ ...previous, is_submittable: value }))} /><span>Require submission before approval</span></label>
                    <label className="flex items-center gap-2 rounded-lg border p-3 text-sm"><Switch checked={form.is_child_table} onCheckedChange={(value) => setForm((previous) => ({ ...previous, is_child_table: value }))} /><span>Use only as rows inside another record</span></label>
                    <label className="flex items-center gap-2 rounded-lg border p-3 text-sm"><Switch checked={form.is_single} onCheckedChange={(value) => setForm((previous) => ({ ...previous, is_single: value }))} /><span>Allow one record of this type</span></label>
                  </div>
                </CardContent>
              </Card>
              <DocConstraintsEditor form={form} setForm={setForm} />
              <PublicAccessEditor form={form} setForm={setForm} />
            </div>
          )}

          {step === 'Screens' && (
            <Card className="shadow-none">
              <CardHeader className="pb-2">
                <CardTitle className="flex items-center gap-2">
                  Which screens should Undakit create?
                  <HelpTooltip label="Screens help">These are generated page manifests connected to this doctype.</HelpTooltip>
                </CardTitle>
              </CardHeader>
              <CardContent className="grid gap-2 md:grid-cols-2">
                {STANDARD_PAGE_KINDS.map((screen) => {
                  const selected = selectedScreens.includes(screen.kind)
                  return (
                    <button
                      key={screen.kind}
                      type="button"
                      className={cn(
                        'rounded-lg border p-4 text-left transition-colors',
                        selected ? 'border-foreground bg-foreground text-background' : 'bg-card hover:bg-muted/40',
                      )}
                      onClick={() => setSelectedScreens(toggleScreen(selectedScreens, screen.kind))}
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div>
                          <p className="flex items-center gap-1.5 font-medium">
                            {screen.label}
                            <HelpTooltip label={`${screen.label} help`}>{screen.description}</HelpTooltip>
                          </p>
                        </div>
                        <Badge variant={selected ? 'secondary' : 'outline'}>{selected ? 'Included' : 'Optional'}</Badge>
                      </div>
                    </button>
                  )
                })}
              </CardContent>
            </Card>
          )}

          {step === 'Review' && (
            <Card className="shadow-none">
              <CardHeader className="pb-2">
                <CardTitle>Review and create</CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="grid gap-3 md:grid-cols-4">
                  <SummaryCard label="Data object" value={form.name || 'Missing'} />
                  <SummaryCard label="Fields" value={`${form.fields.filter((field) => field.fieldname).length}`} />
                  <SummaryCard label="Child tables" value={`${form.fields.filter((field) => field.fieldtype === 'Table').length}`} />
                  <SummaryCard label="Screens" value={`${selectedScreens.length}`} />
                </div>
                {relatedDoctypes.length > 0 && (
                  <div className="rounded-xl border bg-muted/20 p-4">
                    <p className="text-sm font-medium">Included child row types</p>
                    {relatedDoctypes.map((doctype) => (
                      <div key={doctype.name} className="mt-2">
                        <p className="text-sm">{doctype.name}</p>
                        <p className="text-xs text-muted-foreground">{doctype.fields.map((field) => field.label).join(' · ')}</p>
                      </div>
                    ))}
                    <p className="mt-2 text-xs text-muted-foreground">These row types will be saved together with this data object as one versioned draft.</p>
                  </div>
                )}
                <div className="rounded-xl border bg-muted/20 p-4">
                  <p className="text-sm font-medium">Created screens</p>
                  <div className="mt-2 flex flex-wrap gap-2">
                    {selectedScreens.length ? selectedScreens.map((screen) => (
                      <Badge key={screen} variant="secondary">{screen}</Badge>
                    )) : <span className="text-sm text-muted-foreground">No screens selected.</span>}
                  </div>
                </div>
              </CardContent>
            </Card>
          )}

          <div className="flex items-center justify-between rounded-lg border bg-background p-3">
            <Button variant="ghost" disabled={stepIndex === 0 || saving} onClick={() => setStep(WIZARD_STEPS[Math.max(stepIndex - 1, 0)])}>
              Back
            </Button>
            <div className="flex gap-2">
              {step !== 'Review' ? (
                <Button disabled={saving} onClick={goNext}>Continue</Button>
              ) : (
                <Button disabled={issues.length > 0 || saving || draftSaveUncertain} onClick={onCreate}>
                  {saving ? 'Saving draft...' : 'Save draft and screens'}
                </Button>
              )}
            </div>
          </div>
        </section>
      </main>
    </div>
  )
}

function SummaryCard({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-lg border bg-muted/20 p-4">
      <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">{label}</p>
      <p className="mt-2 text-lg font-semibold">{value}</p>
    </div>
  )
}

function WizardAssistantPanel({
  form,
  setForm,
  setSelectedScreens,
  setStep,
}: {
  form: DocType
  setForm: (value: DocType | ((previous: DocType) => DocType)) => void
  setSelectedScreens: (screens: StandardPageKind[]) => void
  setStep: (step: WizardStep) => void
}) {
  const [prompt, setPrompt] = useState('')
  const [material, setMaterial] = useState('')
  const [materialNote, setMaterialNote] = useState<string | null>(null)
  const [draft, setDraft] = useState<AssistantDraft | null>(null)
  const [expanded, setExpanded] = useState(false)
  const [showImport, setShowImport] = useState(false)

  const generateDraft = () => {
    const next = material.trim() ? inferMaterialDraft(material, form) : buildGenericEditorDraft(form.name)
    setDraft(next)
  }

  const handleMaterialFile = async (file: File | undefined) => {
    if (!file) return
    if (file.type.startsWith('image/')) {
      setMaterialNote('Image received. OCR extraction needs the typed backend AI endpoint; paste visible labels for now.')
      return
    }
    const text = await file.text()
    setMaterial(text.slice(0, 12_000))
    setMaterialNote(`Loaded ${file.name}. Review the extracted draft before applying.`)
  }

  const applyDraft = () => {
    if (!draft) return
    setForm((previous) => {
      const base = previous.name.trim() ? previous : {
        ...previous,
        name: genericEditorDefaults().name,
        module: previous.module || genericEditorDefaults().module,
      }
      return applyStarterTemplate(base, draft.fields)
    })
    setSelectedScreens(draft.screens)
    setStep('Fields')
  }

  return (
    <Card className="shadow-none">
      <CardHeader className="space-y-0 p-3">
        <div className="flex items-center gap-2">
          <button
            type="button"
            className="flex flex-1 items-center justify-between gap-3 rounded-md text-left"
            aria-expanded={expanded}
            onClick={() => setExpanded((value) => !value)}
          >
            <CardTitle className="text-sm">AI automation support</CardTitle>
            <ChevronDown className={cn('h-4 w-4 shrink-0 text-muted-foreground transition-transform', expanded && 'rotate-180')} />
          </button>
          <HelpTooltip label="AI automation support help">AI tool used to support automation setup from workflow notes, CSVs, or existing material.</HelpTooltip>
        </div>
      </CardHeader>
      {expanded && (
        <CardContent className="space-y-3 pt-0">
          <Textarea
            value={prompt}
            onChange={(event) => setPrompt(event.target.value)}
            placeholder="Describe the automation or workflow..."
            className="min-h-16 text-xs"
          />
          <div className="flex flex-wrap items-center gap-2">
            <Button type="button" size="sm" variant="outline" disabled={!prompt.trim() && !material.trim()} onClick={generateDraft}>
              Suggest
            </Button>
            <Button type="button" size="sm" disabled={!draft} onClick={applyDraft}>
              Apply
            </Button>
            <Button type="button" size="sm" variant="ghost" onClick={() => setShowImport((value) => !value)}>
              {showImport ? 'Hide import' : 'Import file'}
            </Button>
          </div>
          {showImport && (
            <div className="rounded-lg border bg-muted/20 p-2">
              <FieldLabelWithHelp label="Material" help="Paste CSV headers, a checklist, or notes. Text files are read locally before suggestions are generated." className="text-xs" />
              <Textarea
                value={material}
                onChange={(event) => setMaterial(event.target.value)}
                placeholder="customer,status,next_action,due_date"
                className="mt-1 min-h-16 text-xs"
              />
              <Input
                type="file"
                accept=".csv,.txt,.md,text/csv,text/plain,image/*"
                className="mt-2 h-8 text-xs"
                onChange={(event) => void handleMaterialFile(event.target.files?.[0])}
              />
              {materialNote && <p className="mt-1 text-xs text-muted-foreground">{materialNote}</p>}
            </div>
          )}
          {draft && (
            <div className="space-y-2 rounded-lg border bg-muted/20 p-3 text-xs">
              <p className="font-medium">{draft.reply}</p>
              <div className="flex flex-wrap gap-1">
                {draft.fields.map(([label, type]) => (
                  <Badge key={`${label}:${type}`} variant="secondary">{label}</Badge>
                ))}
              </div>
              <p className="text-muted-foreground">Screens: {draft.screens.join(', ')}</p>
            </div>
          )}
        </CardContent>
      )}
    </Card>
  )
}

function DocConstraintsEditor({
  form,
  setForm,
}: {
  form: DocType
  setForm: (value: DocType | ((previous: DocType) => DocType)) => void
}) {
  const constraints = form.doc_constraints || []

  const updateConstraint = (index: number, updates: Partial<DocConstraint>) => {
    setForm((previous) => {
      const next = [...(previous.doc_constraints || [])]
      next[index] = { ...next[index], ...updates }
      return { ...previous, doc_constraints: next }
    })
  }

  const addConstraint = () => {
    setForm((previous) => ({
      ...previous,
      doc_constraints: [...(previous.doc_constraints || []), { ...EMPTY_DOC_CONSTRAINT }],
    }))
  }

  const removeConstraint = (index: number) => {
    setForm((previous) => ({
      ...previous,
      doc_constraints: (previous.doc_constraints || []).filter((_, i) => i !== index),
    }))
  }

  return (
    <Card className="shadow-none">
      <CardHeader className="pb-2">
        <CardTitle className="flex items-center justify-between gap-3">
          <span>Document constraints</span>
          <Button variant="outline" size="sm" onClick={addConstraint}>
            <Plus className="mr-2 h-4 w-4" />
            Add rule
          </Button>
        </CardTitle>
        <CardDescription>Rules checked before a record is saved.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-3">
        {constraints.length === 0 && (
          <p className="text-sm text-muted-foreground">No document constraints yet.</p>
        )}
        {constraints.map((constraint, index) => (
          <div key={index} className="rounded-lg border p-3 space-y-3">
            <div className="grid gap-3 md:grid-cols-3">
              <div className="space-y-1.5">
                <Label>Type</Label>
                <SelectField value={constraint.type || ''} onChange={(event) => { const value = event.target.value; updateConstraint(index, { type: value || 'Predicate' }); }}>
                  {['Predicate', 'field_dependency', 'cross_field', 'immutable_after'].map((type) => (
                  <option key={type} value={type}>{type}</option>
                  ))}
                </SelectField>
              </div>
              <div className="space-y-1.5">
                <Label>Description</Label>
                <Input value={constraint.description || ''} onChange={(event) => updateConstraint(index, { description: event.target.value })} />
              </div>
              <div className="space-y-1.5">
                <Label>Message</Label>
                <Input value={constraint.message} onChange={(event) => updateConstraint(index, { message: event.target.value })} />
              </div>
            </div>

            <div className="grid gap-3 md:grid-cols-3">
              <div className="space-y-1.5 md:col-span-2">
                <Label>Predicate</Label>
                <LispAutocomplete
                  value={constraint.predicate || ''}
                  onChange={(value) => updateConstraint(index, { predicate: value })}
                  placeholder="(> end_date start_date)"
                  fieldNames={form.fields.map((field) => field.fieldname)}
                />
              </div>
              <div className="space-y-1.5">
                <Label>Condition</Label>
                <Input value={constraint.condition || ''} onChange={(event) => updateConstraint(index, { condition: event.target.value })} />
              </div>
            </div>

            <div className="grid gap-3 md:grid-cols-3">
              <div className="space-y-1.5">
                <Label>Require fields</Label>
                <Textarea value={joinList(constraint.require_fields)} onChange={(event) => updateConstraint(index, { require_fields: splitList(event.target.value) })} className="min-h-20" />
              </div>
              <div className="space-y-1.5">
                <Label>Field</Label>
                <Input value={constraint.field || ''} onChange={(event) => updateConstraint(index, { field: event.target.value })} />
              </div>
              <div className="space-y-1.5">
                <Label>Group by</Label>
                <Textarea value={joinList(constraint.group_by)} onChange={(event) => updateConstraint(index, { group_by: splitList(event.target.value) })} className="min-h-20" />
              </div>
            </div>

            <div className="grid gap-3 md:grid-cols-3">
              <div className="space-y-1.5">
                <Label>LHS</Label>
                <Input value={constraint.lhs || ''} onChange={(event) => updateConstraint(index, { lhs: event.target.value })} />
              </div>
              <div className="space-y-1.5">
                <Label>Operator</Label>
                <Input value={constraint.operator || ''} onChange={(event) => updateConstraint(index, { operator: event.target.value })} />
              </div>
              <div className="space-y-1.5">
                <Label>RHS</Label>
                <Input value={constraint.rhs || ''} onChange={(event) => updateConstraint(index, { rhs: event.target.value })} />
              </div>
            </div>

            <div className="grid gap-3 md:grid-cols-3">
              <div className="space-y-1.5">
                <Label>Fields</Label>
                <Textarea value={joinList(constraint.fields)} onChange={(event) => updateConstraint(index, { fields: splitList(event.target.value) })} className="min-h-20" />
              </div>
              <div className="space-y-1.5">
                <Label>Status field</Label>
                <Input value={constraint.status_field || ''} onChange={(event) => updateConstraint(index, { status_field: event.target.value })} />
              </div>
              <div className="space-y-1.5">
                <Label>Status values</Label>
                <Textarea value={joinList(constraint.status_values)} onChange={(event) => updateConstraint(index, { status_values: splitList(event.target.value) })} className="min-h-20" />
              </div>
            </div>

            <div className="grid gap-3 md:grid-cols-3">
              <div className="space-y-1.5">
                <Label>Immutable fields</Label>
                <Textarea value={joinList(constraint.immutable_fields)} onChange={(event) => updateConstraint(index, { immutable_fields: splitList(event.target.value) })} className="min-h-20" />
              </div>
              <div className="space-y-1.5">
                <Label>Value</Label>
                <Input value={constraint.value != null ? String(constraint.value) : ''} onChange={(event) => updateConstraint(index, { value: parseConstraintValue(event.target.value) })} />
              </div>
              <div className="space-y-1.5">
                <Label>Nested constraints</Label>
                <ConstraintListEditor
                  constraints={constraint.constraints || []}
                  onChange={(next) => updateConstraint(index, { constraints: next })}
                />
              </div>
            </div>

            <div className="flex justify-end">
              <Button variant="ghost" size="sm" className="text-destructive" onClick={() => removeConstraint(index)}>Remove rule</Button>
            </div>
          </div>
        ))}
      </CardContent>
    </Card>
  )
}

function PublicAccessEditor({
  form,
  setForm,
}: {
  form: DocType
  setForm: (value: DocType | ((previous: DocType) => DocType)) => void
}) {
  const pa = form.public_access || { ...EMPTY_PUBLIC_ACCESS }
  const updateAccess = (updates: Partial<PublicAccess>) => {
    setForm((previous) => ({
      ...previous,
      public_access: {
        ...(previous.public_access || { ...EMPTY_PUBLIC_ACCESS }),
        ...updates,
      },
    }))
  }
  const updatePublicRecords = (enabled: boolean) => {
    setForm((previous) => {
      const next = ensurePublicVisibilityConvention(previous, enabled)
      return next
    })
  }
  const updateFilter = (index: number, updates: Partial<PublicFilter>) => {
    setForm((previous) => {
      const current = previous.public_access || { ...EMPTY_PUBLIC_ACCESS }
      const nextFilters = [...(current.filters || [])]
      nextFilters[index] = { ...nextFilters[index], ...updates }
      return {
        ...previous,
        public_access: {
          ...current,
          filters: nextFilters,
        },
      }
    })
  }

  return (
    <Card className="shadow-none">
      <CardHeader className="pb-2">
        <CardTitle className="flex items-center justify-between gap-3">
          <span className="flex items-center gap-1.5">
            Public records
            <HelpTooltip label="Public records help">
              Enable this when selected records may be listed or read through public access. New records stay private until marked public.
            </HelpTooltip>
          </span>
          <label className="flex items-center gap-2 text-sm font-normal">
            <Switch checked={pa.enabled} onCheckedChange={updatePublicRecords} />
            Enable convention
          </label>
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="grid gap-3 md:grid-cols-2">
          <label className="flex items-center gap-2 rounded-lg border bg-muted/20 p-3 text-sm">
            <Switch checked={pa.list} onCheckedChange={(value) => updateAccess({ list: value })} />
            <span>Allow list</span>
          </label>
          <label className="flex items-center gap-2 rounded-lg border bg-muted/20 p-3 text-sm">
            <Switch checked={pa.read} onCheckedChange={(value) => updateAccess({ read: value })} />
            <span>Allow read</span>
          </label>
        </div>
        <div className="grid gap-3 md:grid-cols-2">
          <div className="space-y-1.5">
            <Label>Fields</Label>
            <Textarea value={joinList(pa.fields)} onChange={(event) => updateAccess({ fields: splitList(event.target.value) })} className="min-h-20" />
          </div>
          <div className="space-y-1.5">
            <Label>Sort field</Label>
            <Input value={pa.sort_field} onChange={(event) => updateAccess({ sort_field: event.target.value })} />
            <Label className="mt-3 block">Sort order</Label>
            <SelectField value={pa.sort_order} onChange={(event) => { const value = event.target.value; updateAccess({ sort_order: value || 'DESC' }); }} className="mt-1">
              <option value="ASC">ASC</option>
              <option value="DESC">DESC</option>
            </SelectField>
          </div>
        </div>
        <div className="grid gap-3 md:grid-cols-2">
          <div className="space-y-1.5">
            <Label>Max limit</Label>
            <Input value={String(pa.max_limit ?? '')} onChange={(event) => updateAccess({ max_limit: toNumberOrZero(event.target.value) })} />
          </div>
          <div className="space-y-1.5">
            <Label>Cache max age</Label>
            <Input value={String(pa.cache_max_age ?? '')} onChange={(event) => updateAccess({ cache_max_age: toNumberOrZero(event.target.value) })} />
          </div>
        </div>
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <Label>Filters</Label>
            <Button variant="outline" size="sm" onClick={() => updateAccess({ filters: [...pa.filters, { field: '', op: 'equals', value: '' }] })}>
              <Plus className="mr-2 h-4 w-4" />
              Add filter
            </Button>
          </div>
          {pa.enabled && pa.filters.length === 1 && pa.filters[0].field === PUBLIC_VISIBILITY_FIELDNAME && (
            <p className="text-xs text-muted-foreground">
              The visibility filter is locked to `is_public = true` while public records are enabled.
            </p>
          )}
          {(pa.filters || []).map((filter, index) => (
            <div key={index} className="grid gap-2 md:grid-cols-[1fr_1fr_1fr_auto]">
              <Input
                value={filter.field}
                onChange={(event) => updateFilter(index, { field: event.target.value })}
                placeholder="status"
                disabled={pa.enabled && filter.field === PUBLIC_VISIBILITY_FIELDNAME}
              />
              <SelectField value={filter.op || ''} onChange={(event) => { const value = event.target.value; updateFilter(index, { op: value || 'equals' }); }} disabled={pa.enabled && filter.field === PUBLIC_VISIBILITY_FIELDNAME}>
                <option value="equals">equals</option>
                <option value="not_equals">not_equals</option>
                <option value="in">in</option>
                <option value="is_set">is_set</option>
                <option value="is_not_set">is_not_set</option>
              </SelectField>
              <Input
                value={String(filter.value ?? '')}
                onChange={(event) => updateFilter(index, { value: event.target.value })}
                placeholder="published"
                disabled={pa.enabled && filter.field === PUBLIC_VISIBILITY_FIELDNAME}
              />
              <Button
                variant="ghost"
                size="icon"
                className="text-destructive"
                onClick={() => updateAccess({ filters: pa.filters.filter((_, i) => i !== index) })}
                disabled={pa.enabled && filter.field === PUBLIC_VISIBILITY_FIELDNAME}
              >
                <Trash2 className="h-4 w-4" />
              </Button>
            </div>
          ))}
        </div>
      </CardContent>
    </Card>
  )
}

function ConstraintListEditor({
  constraints,
  onChange,
  addLabel = 'Add nested constraint',
  emptyLabel = 'No nested constraints.',
}: {
  constraints: Constraint[]
  onChange: (constraints: Constraint[]) => void
  addLabel?: string
  emptyLabel?: string
}) {
  const updateConstraint = (index: number, updates: Partial<Constraint>) => {
    const next = [...constraints]
    next[index] = { ...next[index], ...updates }
    onChange(next)
  }

  return (
    <div className="space-y-3">
      {(constraints || []).length === 0 && <p className="text-xs text-muted-foreground">{emptyLabel}</p>}
      {(constraints || []).map((constraint, index) => (
        <div key={index} className="rounded-md border p-2 space-y-2">
          <div className="grid gap-2 md:grid-cols-2">
            <SelectField value={constraint.type || ''} onChange={(event) => { const value = event.target.value; updateConstraint(index, { type: value || 'max' }); }}>
              {['max', 'min', 'max_length', 'min_length', 'max_rows', 'min_rows', 'regex', 'one_of', 'not_one_of', 'min_date', 'max_date', 'exists', 'unique_in', 'required_if'].map((type) => (
              <option key={type} value={type}>{type}</option>
              ))}
            </SelectField>
            <Input value={constraint.message} onChange={(event) => updateConstraint(index, { message: event.target.value })} placeholder="message" />
          </div>
          <ConstraintFieldsEditor constraint={constraint} onChange={(updates) => updateConstraint(index, updates)} />
          <div className="flex justify-end">
            <Button variant="ghost" size="sm" className="text-destructive" onClick={() => onChange(constraints.filter((_, i) => i !== index))}>Remove</Button>
          </div>
        </div>
      ))}
      <Button variant="outline" size="sm" onClick={() => onChange([...(constraints || []), { type: 'max', message: '' }])}>
        <Plus className="mr-2 h-4 w-4" />
        {addLabel}
      </Button>
    </div>
  )
}

function ConstraintFieldsEditor({
  constraint,
  onChange,
}: {
  constraint: Constraint
  onChange: (updates: Partial<Constraint>) => void
}) {
  return (
    <div className="grid gap-2 md:grid-cols-3">
      <Input value={constraint.value != null ? String(constraint.value) : ''} onChange={(event) => onChange({ value: parseConstraintValue(event.target.value) })} placeholder="value" />
      <Input value={joinList(constraint.values)} onChange={(event) => onChange({ values: splitList(event.target.value) })} placeholder="values" />
      <Input value={constraint.pattern || ''} onChange={(event) => onChange({ pattern: event.target.value })} placeholder="pattern" />
      <Input value={constraint.condition || ''} onChange={(event) => onChange({ condition: event.target.value })} placeholder="condition" />
      <Input value={constraint.scope || ''} onChange={(event) => onChange({ scope: event.target.value })} placeholder="scope" />
    </div>
  )
}

function joinList(values?: string[]): string {
  return (values || []).join('\n')
}

function splitList(value: string): string[] {
  return value
    .split(/[\n,]/)
    .map((entry) => entry.trim())
    .filter(Boolean)
}

function parseConstraintValue(value: string): any {
  const trimmed = value.trim()
  if (trimmed === '') return undefined
  const numeric = Number(trimmed)
  if (!Number.isNaN(numeric) && trimmed === String(numeric)) return numeric
  if (trimmed === 'true') return true
  if (trimmed === 'false') return false
  return value
}

function toNumberOrZero(value: string): number {
  const numeric = Number(value)
  return Number.isFinite(numeric) ? numeric : 0
}

function jumpToEditorSection(id: string) {
  const target = document.getElementById(id)
  if (!target) return
  const disclosure = target.closest('details')
  if (disclosure) disclosure.open = true
  requestAnimationFrame(() => target.scrollIntoView({ behavior: 'smooth', block: 'start' }))
}

function validateWizardStep(form: DocType, step: WizardStep): string | null {
  if (step === 'Name') {
    if (!form.name.trim()) return 'Name is required.'
    if (!form.module.trim()) return 'Area is required.'
  }
  if (step === 'Fields') {
    const fields = form.fields
      .map((field, index) => slugField(field.fieldname || field.label || `field_${index + 1}`))
      .filter(Boolean)
    if (fields.length === 0) return 'Add at least one field.'
    if (new Set(fields).size !== fields.length) return 'Field keys must be unique after system names are reserved.'
  }
  return null
}

function validateWizardConfiguration(form: DocType, relatedDoctypes: DocType[], existing: DocType[]): DraftIssue[] {
  const issues = validateWizardDoctype(form, existing)
  for (const [index, child] of relatedDoctypes.entries()) {
    issues.push(...validateWizardDoctype(child, [
      ...existing,
      form,
      ...relatedDoctypes.filter((_, childIndex) => childIndex !== index),
    ]))
  }

  for (const doctype of [form, ...relatedDoctypes]) {
    const fieldNames = new Set(doctype.fields.map((field, index) => slugField(field.fieldname || field.label || `field_${index + 1}`)))
    if (doctype.title_field.trim() && !fieldNames.has(slugField(doctype.title_field))) {
      issues.push({ field: 'title_field', message: `Choose a title field that exists in ${doctype.name || 'this record type'}.` })
    }
    const missingSearchFields = (doctype.search_fields || '').split(',').map((name) => name.trim()).filter((name) => name && !fieldNames.has(slugField(name)))
    if (missingSearchFields.length > 0) {
      issues.push({ field: 'search_fields', message: `Remove unavailable search fields from ${doctype.name || 'this record type'}: ${missingSearchFields.join(', ')}.` })
    }
  }

  const types = [...existing, ...relatedDoctypes]
  for (const field of form.fields.filter((item) => item.fieldtype === 'Table')) {
    const name = field.options.trim()
    const target = types.find((doctype) => doctype.name.toLowerCase() === name.toLowerCase())
    if (!name) issues.push({ field: field.fieldname, message: `Choose a child row type for ${field.label || field.fieldname}.` })
    else if (!target) issues.push({ field: field.fieldname, message: `The child row type “${name}” does not exist yet.` })
    else if (!target.is_child_table) issues.push({ field: field.fieldname, message: `“${name}” must be a child row type.` })
  }
  return issues
}

function formatPreviewBlockers(blocked: Array<{ message: string; change: string }>): string {
  const top = blocked.slice(0, 3).map((entry) => entry.message || entry.change)
  return top.join(' ')
}

function PreflightSummary({ preview }: { preview: Awaited<ReturnType<typeof dryRunDoctype>> }) {
  const hasWarnings = preview.warnings.length > 0
  const hasBlocked = preview.blocked.length > 0
  const tone = hasBlocked ? 'border-destructive/50 bg-destructive/10 text-destructive' : hasWarnings ? 'border-amber-500/40 bg-amber-50 text-amber-900' : 'border-green-500/40 bg-green-50 text-green-900'

  return (
    <div className={cn('rounded-lg border p-3 text-sm', tone)}>
      <p className="font-medium">
        {hasBlocked ? 'Activation needs attention' : hasWarnings ? 'Activation looks mostly good' : 'Ready to activate'}
      </p>
      <p className="mt-1 text-sm">
        {hasBlocked
          ? 'Fix the blocked items below before saving and activating.'
          : hasWarnings
            ? 'Warnings are safe to review, but they may affect existing records.'
            : 'No blocking issues were found in the current configuration.'}
      </p>
      {(hasBlocked || hasWarnings) && (
        <ul className="mt-2 space-y-1 text-sm">
          {[...preview.blocked, ...preview.warnings].slice(0, 4).map((entry) => (
            <li key={`${entry.doctype}:${entry.change}:${entry.field ?? ''}`}>- {entry.message}</li>
          ))}
        </ul>
      )}
    </div>
  )
}

function inferMaterialDraft(material: string, form: DocType): AssistantDraft {
  const fields = extractMaterialFields(material)
  return {
    reply: fields.length
      ? `I found ${fields.length} fields from your material. Review names and types before creating.`
      : 'I could not confidently extract fields, so I drafted a generic record structure.',
    fields: fields.length ? fields : [['Title', 'Data'], ['Status', 'Select'], ['Date', 'Date'], ['Notes', 'Text']],
    screens: chooseScreensForFields(fields, form),
  }
}

function extractMaterialFields(material: string): Array<[string, Field['fieldtype']]> {
  const firstMeaningfulLine = material
    .split(/\r?\n/)
    .map((line) => line.trim())
    .find((line) => line && !line.startsWith('#')) || ''
  const csvLike = firstMeaningfulLine.includes(',') || firstMeaningfulLine.includes('\t') || firstMeaningfulLine.includes(';')
  const rawNames = csvLike
    ? firstMeaningfulLine.split(/,|\t|;/)
    : material.split(/\r?\n/).flatMap((line) => line.split(/:|-/).slice(0, 1))

  return rawNames
    .map((name) => name.trim().replace(/^["']|["']$/g, ''))
    .filter((name) => name.length > 1)
    .slice(0, 14)
    .map((name) => [titleCase(name.replace(/_/g, ' ')), inferFieldType(name)])
}

function inferFieldType(name: string): Field['fieldtype'] {
  const normalized = name.toLowerCase()
  if (normalized.includes('date') || normalized.includes('deadline') || normalized.includes('due')) return 'Date'
  if (normalized.includes('time')) return 'Datetime'
  if (normalized.includes('percent') || normalized.includes('percentage') || normalized.includes('margin')) return 'Percent'
  if (normalized.includes('rate') || normalized.includes('ratio') || normalized.includes('precision') || normalized.includes('factor')) return 'Float'
  if (normalized.includes('amount') || normalized.includes('price') || normalized.includes('cost') || normalized.includes('total')) return 'Currency'
  if (normalized.includes('qty') || normalized.includes('quantity') || normalized.includes('count')) return 'Int'
  if (normalized.includes('status') || normalized.includes('stage') || normalized.includes('priority') || normalized.includes('type')) return 'Select'
  if (normalized.includes('secret') || normalized.includes('password') || normalized.includes('token')) return 'Password'
  if (normalized.includes('json') || normalized.includes('config') || normalized.includes('metadata') || normalized.includes('payload')) return 'JSON'
  if (normalized.includes('details') || normalized.includes('description') || normalized.includes('body') || normalized.includes('content') || normalized.includes('notes') || normalized.includes('remarks')) return 'Text Editor'
  if (normalized.includes('table') || normalized.includes('items') || normalized.includes('lines') || normalized.includes('rows')) return 'Table'
  if (normalized.includes('reference') || normalized.includes('related doctype') || normalized.includes('dynamic link')) return 'Dynamic Link'
  if (normalized.includes('owner') || normalized.includes('user')) return 'Link'
  if (normalized.includes('note') || normalized.includes('description') || normalized.includes('comment')) return 'Text'
  if (normalized.includes('audio') || normalized.includes('voice') || normalized.includes('recording') || normalized.includes('sound')) return 'Attach Audio'
  if (normalized.includes('photo') || normalized.includes('image') || normalized.includes('picture') || normalized.includes('avatar') || normalized.includes('logo')) return 'Attach Image'
  if (normalized.includes('file') || normalized.includes('attachment') || normalized.includes('document') || normalized.includes('pdf')) return 'Attach'
  if (normalized.startsWith('is_') || normalized.includes('done')) return 'Check'
  return 'Data'
}

function chooseScreensForFields(fields: Array<[string, Field['fieldtype']]>, form: DocType): StandardPageKind[] {
  const hasMoney = fields.some(([, type]) => type === 'Currency')
  const hasManyFields = fields.length > 6
  if (form.is_submittable || hasMoney) return ['table', 'detail', 'form']
  if (hasManyFields) return ['table', 'form']
  return ['table', 'cards', 'form']
}

function normalizeWizardDoctype(form: DocType): DocType {
  return normalizeDoctypeForSave(form)
}

function normalizeDoctypeForSave(form: DocType): DocType {
  const prepared = ensurePublicVisibilityConvention(form, Boolean(form.public_access?.enabled))
  const fields = prepared.fields
    .map((field, index) => ({
      ...field,
      fieldname: slugField(field.fieldname || field.label || `field_${index + 1}`),
      label: field.label || titleCase(field.fieldname || `Field ${index + 1}`),
      options: field.fieldtype === 'Select' ? normalizeSelectOptions(field.options) : field.options,
    }))
    .filter((field) => field.fieldname)

  const publicAccess = prepared.public_access ? {
    ...prepared.public_access,
    enabled: Boolean(prepared.public_access.enabled),
    list: Boolean(prepared.public_access.enabled ? prepared.public_access.list ?? true : prepared.public_access.list),
    read: Boolean(prepared.public_access.enabled ? prepared.public_access.read ?? true : prepared.public_access.read),
    fields: prepared.public_access.enabled ? normalizePublicFields(prepared.public_access) : prepared.public_access.fields,
    filters: prepared.public_access.enabled ? normalizePublicFilters(prepared.public_access.filters || [], true) : prepared.public_access.filters,
  } : undefined

  return {
    ...prepared,
    resource_name: prepared.resource_name?.trim() || slugField(prepared.name),
    name: titleCase(prepared.name.trim()),
    module: titleCase(prepared.module.trim()),
    title_field: prepared.title_field.trim() || fields[0]?.fieldname || 'title',
    search_fields: prepared.search_fields.trim() || fields.slice(0, 4).map((field) => field.fieldname).join(','),
    sort_field: prepared.sort_field.trim() || 'modified',
    sort_order: prepared.sort_order || 'DESC',
    doc_constraints: prepared.doc_constraints?.filter((constraint) => constraint.type?.trim()) || [],
    public_access: publicAccess,
    fields,
  }
}

function ensurePublicVisibilityConvention(form: DocType, enabled: boolean): DocType {
  if (!enabled && !form.public_access) {
    return form
  }

  const next = {
    ...form,
    public_access: {
      ...(form.public_access || { ...EMPTY_PUBLIC_ACCESS }),
      enabled,
      list: enabled ? true : form.public_access?.list ?? false,
      read: enabled ? true : form.public_access?.read ?? false,
    },
  }

  if (!enabled) {
    return next
  }

  const hasField = next.fields.some((field) => field.fieldname === PUBLIC_VISIBILITY_FIELDNAME)
  const fields = hasField ? [...next.fields] : insertPublicVisibilityField(next.fields)
  const filters = normalizePublicFilters(
    next.public_access?.filters || [],
    true,
  )

  return {
    ...next,
    fields,
    public_access: {
      ...(next.public_access || { ...EMPTY_PUBLIC_ACCESS }),
      enabled: true,
      list: true,
      read: true,
      fields: normalizePublicFields(next.public_access),
      filters,
    },
  }
}

function insertPublicVisibilityField(fields: Field[]): Field[] {
  const publicField = createPublicVisibilityField()
  const next = [...fields]
  const statusIndex = next.findIndex((field) => field.fieldname === 'status')
  if (statusIndex >= 0) {
    next.splice(statusIndex + 1, 0, publicField)
    return next
  }
  if (next.length > 0) {
    next.splice(Math.min(1, next.length), 0, publicField)
    return next
  }
  return [publicField]
}

function createPublicVisibilityField(): Field {
  return {
    ...EMPTY_FIELD,
    fieldname: PUBLIC_VISIBILITY_FIELDNAME,
    fieldtype: 'Check',
    label: 'Public',
    default: '0',
    in_list_view: true,
    in_standard_filter: true,
    description: 'Marks records that should be visible through public access routes.',
  }
}

function normalizePublicFields(publicAccess?: PublicAccess): string[] {
  const seen = new Set<string>()
  const fields: string[] = []

  for (const fieldname of publicAccess?.fields || []) {
    const normalized = fieldname.trim()
    if (!normalized || normalized === PUBLIC_VISIBILITY_FIELDNAME) continue
    if (seen.has(normalized)) continue
    seen.add(normalized)
    fields.push(normalized)
  }

  if (fields.length === 0) {
    fields.push('name')
  }

  return fields
}

function normalizePublicFilters(filters: PublicFilter[], enabled: boolean): PublicFilter[] {
  if (!enabled) {
    return filters
  }

  const next = filters.filter((filter) => {
    const field = filter.field?.trim()
    if (!field) return false
    if (field === PUBLIC_VISIBILITY_FIELDNAME) return false
    return true
  })
  next.unshift(PUBLIC_VISIBILITY_FILTER)
  return next
}

function applyStarterTemplate(form: DocType, fields: Array<StarterField | [string, Field['fieldtype']]>): DocType {
  const starterFields = fields.map((entry, index) => {
    const field: StarterField = Array.isArray(entry)
      ? { label: entry[0], fieldtype: entry[1] }
      : entry
    return {
      ...createWizardField(field.label, field.fieldtype, index < 3),
      ...field,
      fieldname: slugField(field.label),
    }
  })
  const titleField = starterFields.find((field) => ['Data', 'User', 'Link'].includes(field.fieldtype))?.fieldname ?? starterFields[0]?.fieldname ?? form.title_field
  const searchFields = starterFields.filter((field) => field.search_index).map((field) => field.fieldname).slice(0, 4)
  return {
    ...form,
    title_field: titleField,
    search_fields: searchFields.join(',') || titleField,
    fields: starterFields,
  }
}

function buildStarterChildDoctypes(tables: StarterChildTable[], module: string, existing: DocType[]): DocType[] {
  return tables.flatMap((table) => {
    const current = existing.find((doctype) => doctype.name.toLowerCase() === table.name.toLowerCase())
    if (current) return []
    const fields = table.fields.map((field, index) => ({
      ...createWizardField(field.label, field.fieldtype, field.in_list_view ?? index < 3),
      ...field,
      fieldname: slugField(field.label),
    }))
    const titleField = fields.find((field) => field.fieldtype !== 'Section Break' && field.fieldtype !== 'Column Break' && field.fieldtype !== 'Heading')?.fieldname ?? fields[0]?.fieldname ?? 'title'
    return [{
      ...EMPTY_DOCTYPE,
      name: table.name,
      resource_name: slugField(table.name),
      module,
      is_child_table: true,
      title_field: titleField,
      search_fields: titleField,
      description: table.description,
      fields,
    }]
  })
}

function createWizardField(label: string, fieldtype: Field['fieldtype'] = 'Data', visible = true): Field {
  return {
    ...EMPTY_FIELD,
    label,
    fieldname: label.trim() ? slugField(label) : '',
    fieldtype,
    options: fieldtype === 'Select' ? 'Open\nClosed' : '',
    in_list_view: visible,
    search_index: visible && ['Data', 'Link'].includes(fieldtype),
  }
}

function applyFieldUpdates(field: Field, updates: Partial<Field>): Field {
  const next = { ...field, ...updates }
  if (updates.label !== undefined && (!field.fieldname || field.fieldname === slugField(field.label))) {
    next.fieldname = slugField(updates.label)
  }
  return next
}

function updateDoctypeField(doctype: DocType, index: number, updates: Partial<Field>): DocType {
  const previousField = doctype.fields[index]
  if (!previousField) return doctype
  const fields = [...doctype.fields]
  const nextField = applyFieldUpdates(previousField, updates)
  fields[index] = nextField
  const title_field = doctype.title_field === previousField.fieldname ? nextField.fieldname : doctype.title_field
  const search_fields = (doctype.search_fields || '').split(',').map((fieldname) => {
    const trimmed = fieldname.trim()
    return trimmed === previousField.fieldname ? nextField.fieldname : trimmed
  }).filter(Boolean).join(',')
  return { ...doctype, fields, title_field, search_fields }
}

function removeDoctypeField(doctype: DocType, index: number): DocType {
  const removed = doctype.fields[index]
  const fields = doctype.fields.filter((_, fieldIndex) => fieldIndex !== index)
  if (!removed) return doctype
  const usableFields = fields.filter((field) => !['Section Break', 'Column Break', 'Heading'].includes(field.fieldtype))
  const title_field = doctype.title_field === removed.fieldname ? usableFields[0]?.fieldname ?? '' : doctype.title_field
  const remainingFieldNames = new Set(fields.map((field, fieldIndex) => slugField(field.fieldname || field.label || `field_${fieldIndex + 1}`)))
  const search_fields = (doctype.search_fields || '').split(',').map((fieldname) => fieldname.trim()).filter((fieldname) => fieldname && fieldname !== removed.fieldname && remainingFieldNames.has(fieldname)).join(',')
  const sort_field = doctype.sort_field === removed.fieldname ? 'modified' : doctype.sort_field
  return { ...doctype, fields, title_field, search_fields: search_fields || usableFields[0]?.fieldname || '', sort_field }
}

function toggleScreen(current: StandardPageKind[], screen: StandardPageKind): StandardPageKind[] {
  return current.includes(screen) ? current.filter((entry) => entry !== screen) : [...current, screen]
}


function normalizeSelectOptions(value: string): string {
  return value.includes('\n') ? value : value.split(',').map((entry) => entry.trim()).filter(Boolean).join('\n')
}

function FieldRow({
  field,
  expanded,
  onToggle,
  onChange,
  onRemove,
  onMoveUp,
  onMoveDown,
  canMoveUp,
  canMoveDown,
  allDoctypes,
}: {
  field: Field
  expanded: boolean
  onToggle: () => void
  onChange: (updates: Partial<Field>) => void
  onRemove: () => void
  onMoveUp: () => void
  onMoveDown: () => void
  canMoveUp: boolean
  canMoveDown: boolean
  allDoctypes: string[]
}) {
  const isLayout = ['Section Break', 'Column Break', 'Heading'].includes(field.fieldtype)
  const typeColor = isLayout ? 'bg-purple-100 text-purple-800' : 'bg-blue-100 text-blue-800'

  return (
    <div className="overflow-hidden rounded-xl border bg-background shadow-sm shadow-black/[0.02]">
      <div className="flex items-center gap-1.5 p-2 sm:gap-2 sm:p-2.5">
        <button
          type="button"
          className="flex min-h-10 min-w-0 flex-1 items-center gap-2 rounded-lg px-2 text-left hover:bg-muted/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          aria-expanded={expanded}
          aria-label={`${expanded ? 'Close' : 'Edit'} field ${field.label || 'New field'}`}
          onClick={onToggle}
        >
          {expanded ? <ChevronDown className="h-4 w-4 shrink-0 text-muted-foreground" /> : <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground" />}
          <span className="min-w-0 flex-1">
            <span className="block truncate text-sm font-medium">{field.label || 'New field'}</span>
            <span className="mt-0.5 block truncate text-xs text-muted-foreground">
              {field.fieldname || 'Field key generated from label'}{field.options && !isLayout ? ` · ${field.options}` : ''}
            </span>
          </span>
          <span className={`hidden shrink-0 rounded-full px-2 py-0.5 text-xs font-medium sm:inline-flex ${typeColor}`}>
            {field.fieldtype}
          </span>
          {field.reqd && <span className="shrink-0 rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-medium text-amber-900 dark:bg-amber-900/30 dark:text-amber-300">Required</span>}
          {field.in_list_view && <span className="hidden shrink-0 rounded-full bg-green-100 px-2 py-0.5 text-[11px] font-medium text-green-900 dark:bg-green-900/30 dark:text-green-300 md:inline-flex">In list</span>}
        </button>
        <div className="flex shrink-0 items-center gap-0.5">
          <Button variant="ghost" size="icon" className="h-8 w-8" aria-label="Move field up" title="Move field up" onClick={() => onMoveUp()} disabled={!canMoveUp}>
            <ChevronRight className="h-3 w-3 rotate-[-90deg]" />
          </Button>
          <Button variant="ghost" size="icon" className="h-8 w-8" aria-label="Move field down" title="Move field down" onClick={() => onMoveDown()} disabled={!canMoveDown}>
            <ChevronRight className="h-3 w-3 rotate-90" />
          </Button>
          <Button variant="ghost" size="icon" className="h-8 w-8 text-muted-foreground hover:text-destructive" aria-label={`Remove field ${field.label || ''}`} title="Remove field" onClick={onRemove}>
            <Trash2 className="h-3.5 w-3.5" />
          </Button>
        </div>
      </div>

      {/* Expanded editor */}
      {expanded && (
        <div className="border-t bg-muted/10 px-4 pb-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mt-3">
            <div>
              <Label>Field label</Label>
              <Input
                value={field.label}
                onChange={(e) => onChange({ label: e.target.value })}
                placeholder="For example, Requester"
              />
            </div>
            <div>
              <Label>Field type</Label>
              <SelectField value={field.fieldtype} onChange={(event) => {
                const fieldtype = event.target.value as Field['fieldtype']
                onChange({ fieldtype, ...(fieldtype === 'User' ? { search_index: false } : {}) })
              }}>
                {FIELD_TYPE_GROUPS.map((group) => (
                  <optgroup key={group.label} label={group.label}>
                    {group.types.map((type) => <option key={type} value={type}>{type}</option>)}
                  </optgroup>
                ))}
              </SelectField>
            </div>
          </div>

          {/* Type-specific options */}
          {field.fieldtype === 'Select' && (
            <div className="mt-3">
              <Label>Options (one per line)</Label>
              <Textarea
                className="mt-1 font-mono min-h-[80px]"
                value={field.options}
                onChange={(e) => onChange({ options: e.target.value })}
                placeholder="Option 1\nOption 2\nOption 3"
              />
            </div>
          )}
          {(field.fieldtype === 'Link' || field.fieldtype === 'Dynamic Link') && (
            <div className="mt-3">
              <Label>Target DocType</Label>
              <SelectField value={field.options} onChange={(event) => { const v = event.target.value; onChange({ options: v || '' }); }} className="mt-1">
                <option value="" disabled>Select target doctype...</option>
                {allDoctypes.map((name) => (
                <option key={name} value={name}>{name}</option>
                ))}
              </SelectField>
            </div>
          )}
          {field.fieldtype === 'Table' && (
            <div className="mt-3">
              <Label>Child DocType Name</Label>
              <Input
                className="mt-1"
                value={field.options}
                onChange={(e) => onChange({ options: e.target.value })}
                placeholder="Related Record"
              />
            </div>
          )}
          {(field.fieldtype === 'Attach' || field.fieldtype === 'Attach Image' || field.fieldtype === 'Attach Audio') && (
            <div className="mt-3">
              <Label>Allowed files</Label>
              <Input
                className="mt-1"
                value={field.accept || ''}
                onChange={(e) => onChange({ accept: e.target.value })}
                placeholder=".pdf,.docx or image/*"
              />
            </div>
          )}

          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            <label className="flex items-center gap-1.5 text-sm">
              <Switch checked={field.reqd} onCheckedChange={(v) => onChange({ reqd: v })} /> Required field
            </label>
            <label className="flex items-center gap-1.5 text-sm">
              <Switch checked={field.in_list_view} onCheckedChange={(v) => onChange({ in_list_view: v })} /> Show in record list
            </label>
          </div>

          {/* Default & Description */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4 mt-4">
            <div>
              <Label>Starting value <span className="font-normal text-muted-foreground">(optional)</span></Label>
              <Input
                value={field.default}
                onChange={(e) => onChange({ default: e.target.value })}
              />
            </div>
            <div>
              <Label>Help text for staff <span className="font-normal text-muted-foreground">(optional)</span></Label>
              <Input
                value={field.description}
                onChange={(e) => onChange({ description: e.target.value })}
              />
            </div>
          </div>

          <Accordion summary="More field settings" className="mt-4 rounded-lg border px-3" >
            <p className="mb-3 text-xs text-muted-foreground">Extra controls for integrations, visibility, and validation.</p>
            <div className="space-y-4">
              <section className="rounded-lg border p-3">
                <h3 className="mb-3 text-sm font-medium">Field identity</h3>
                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <Label>Internal field key</Label>
                    <Input className="mt-1" value={field.fieldname} onChange={(e) => onChange({ fieldname: e.target.value })} placeholder="requester_name" />
                    <p className="mt-1 text-xs text-muted-foreground">Generated from the label. Change it only when an integration needs a specific key.</p>
                  </div>
                  <div>
                    <Label>Previous key</Label>
                    <Input className="mt-1" value={field.renamed_from} onChange={(e) => onChange({ renamed_from: e.target.value })} placeholder="old_field_name" />
                    <p className="mt-1 text-xs text-muted-foreground">Use this when an existing field was renamed so stored data can be migrated.</p>
                  </div>
                </div>
              </section>

              <section className="rounded-lg border p-3">
                <h3 className="mb-3 text-sm font-medium">Visibility and lookup</h3>
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                  <label className="flex items-center gap-1.5 text-sm"><Switch checked={field.unique} onCheckedChange={(v) => onChange({ unique: v })} /> Unique value</label>
                  <label className="flex items-center gap-1.5 text-sm"><Switch checked={field.read_only} onCheckedChange={(v) => onChange({ read_only: v })} /> Read only</label>
                  <label className="flex items-center gap-1.5 text-sm"><Switch checked={field.hidden} onCheckedChange={(v) => onChange({ hidden: v })} /> Hidden</label>
                  <label className="flex items-center gap-1.5 text-sm"><Switch checked={field.bold} onCheckedChange={(v) => onChange({ bold: v })} /> Emphasize label</label>
                  <label className="flex items-center gap-1.5 text-sm"><Switch checked={field.in_standard_filter} onCheckedChange={(v) => onChange({ in_standard_filter: v })} /> Available as filter</label>
                  <label className="flex items-center gap-1.5 text-sm"><Switch checked={field.search_index} disabled={field.fieldtype === 'User'} onCheckedChange={(v) => onChange({ search_index: v })} /> Include in search</label>
                  {field.fieldtype === 'User' && <p className="col-span-full text-xs text-muted-foreground">User fields use identity-aware lookup and cannot use the generic record search index.</p>}
                </div>
              </section>

              <section className="rounded-lg border p-3">
                <h3 className="mb-3 text-sm font-medium">Conditional behavior</h3>
                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <Label>Show when</Label>
                    <Input className="mt-1" value={field.depends_on} onChange={(e) => onChange({ depends_on: e.target.value })} placeholder='status == "Open"' />
                  </div>
                  <div>
                    <Label>Require when</Label>
                    <Input className="mt-1" value={field.mandatory_depends_on} onChange={(e) => onChange({ mandatory_depends_on: e.target.value })} placeholder='status == "Open"' />
                  </div>
                  <div className="sm:max-w-sm">
                    <Label>Apply conditions to</Label>
                    <SelectField value={field.dependency_scope || ''} onChange={(event) => { const value = event.target.value; onChange({ dependency_scope: value || '' }) }} className="mt-1">
                      <option value="" disabled>Choose scope</option>
                      <option value="self">This record</option>
                      <option value="children">Child rows</option>
                      <option value="cross_doctype">Linked records</option>
                    </SelectField>
                  </div>
                </div>
              </section>

              {!isLayout && <section className="rounded-lg border p-3">
                <h3 className="mb-3 text-sm font-medium">Populate and calculate</h3>
                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <Label>Linked field</Label>
                    <Input className="mt-1" value={field.linked_field || ''} onChange={(e) => onChange({ linked_field: e.target.value })} placeholder="product.selling_price" />
                    <p className="mt-1 text-xs text-muted-foreground">Copy a value from a linked record, such as its price.</p>
                  </div>
                  <div>
                    <Label>Calculated expression</Label>
                    <LispAutocomplete className="mt-1 font-mono text-sm" value={field.computed || ''} onChange={(val) => onChange({ computed: val })} placeholder={field.computed?.startsWith('(') ? '(sum "items" "amount")' : 'quantity * unit_price'} />
                  </div>
                </div>
              </section>}

              {!isLayout && <section className="rounded-lg border p-3">
                <h3 className="mb-2 text-sm font-medium">Validation rules</h3>
                <ConstraintListEditor
                  constraints={field.constraints || []}
                  addLabel="Add constraint"
                  emptyLabel="No field constraints yet."
                  onChange={(next) => onChange({ constraints: next.length > 0 ? next : null })}
                />
              </section>}
            </div>
          </Accordion>
        </div>
      )}
    </div>
  )
}
