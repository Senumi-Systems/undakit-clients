import { moveRecordStatus } from '@/lib/api/status-actions'
import { doctypeSchemaQuery } from '@/lib/api/doctype-schema'
import { useEffect, useMemo, useState } from 'react'
import { useQueries, useQuery, useQueryClient } from '@tanstack/react-query'
import { fetchUserDirectoryByNames } from '@/lib/api/system'
import { UndakitApiError } from '@/lib/api/client'
import { firstFailureMessage, mapValidationEntries, validationSummary } from '@/lib/api/validation-errors'
import { createDocument, fetchDocument, fetchRecordHistory, updateDocument } from '@/lib/api/resources'
import { applyComputedFields } from '@/lib/computed-fields'
import { findDependencies } from '@/lib/expression-eval'
import { isLayoutField } from '@/components/forms/FormSection'
import { applyTenantCurrencyDefaults, buildDefaultFormData, isCurrencyCodeField, buildFormSections, getFieldConstraintHint, isFieldRequired, isFieldVisible } from '@/components/forms/form-runtime'
import { toast } from '@/components/ui/toast'
import { clearDocumentDraft, DraftPersistenceError, loadDocumentDraft, saveDocumentDraft } from '@/lib/draft-storage'
import { changedDraftValues, editableDraftValues } from '@/lib/draft-fields'
import { formatRecordHistoryValue } from '@/lib/formatters'
import { useSiteSettings } from '@/lib/site-settings'
import { useTenantCurrencyDefault } from '@/lib/record-currency'
import { humanizeIdentifier } from '@/components/layout/module-navigation'
import { isOwnerControlledDocType } from '@/components/views/owned-module-policy'
import { useRecordWorkflow } from '@/components/views/use-record-workflow'
import { getSitePrefix } from '@/lib/basepath'
import type { DocType, Field } from '@/types/undakit'


function stableSerialize(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(stableSerialize).join(',')}]`
  if (value && typeof value === 'object') {
    return `{${Object.entries(value as Record<string, unknown>).sort(([a], [b]) => a.localeCompare(b)).map(([key, entry]) => `${JSON.stringify(key)}:${stableSerialize(entry)}`).join(',')}}`
  }
  return JSON.stringify(value)
}

// A new record starts in the workflow's first state, unless its status field already has a value.
function withWorkflowStart(fields: Field[], values: Record<string, unknown>, workflow: { state_field: string; states: { state: string }[] } | undefined): Record<string, unknown> {
  const stateField = workflow?.state_field || 'status'
  const start = workflow?.states[0]?.state
  if (!start || !fields.some((field) => field.fieldname === stateField) || (values[stateField] ?? '') !== '') return values
  return { ...values, [stateField]: start }
}

// The record's data loading, draft, edit and save logic, shared by the record route and the record panel.
// `creating` starts a new record of the DocType: defaults instead of a saved record, and Save creates it.
export function useRecordDocument({ doctype, name, creating = false, createDefaults, onSaved, onCreated }: { doctype: string; name: string; creating?: boolean; createDefaults?: Record<string, unknown>; onSaved?: () => void; onCreated?: (name: string) => void }) {
  const queryClient = useQueryClient()
  const { data: siteSettings } = useSiteSettings()
  const currency = siteSettings?.currency || 'KES'
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [conflictLatest, setConflictLatest] = useState<Record<string, any> | null>(null)
  const [conflictChoices, setConflictChoices] = useState<Record<string, 'mine' | 'latest'>>({})
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({})
  const [childFieldErrors, setChildFieldErrors] = useState<Record<string, Record<number, Record<string, string>>>>({})
  const [formData, setFormData] = useState<Record<string, any>>({})
  const [originalFormData, setOriginalFormData] = useState<Record<string, any>>({})
  const [draftLoaded, setDraftLoaded] = useState(false)
  const [draftStorageError, setDraftStorageError] = useState<string | null>(null)

  // TanStack Router reuses this route component when navigating from one
  // record to another. Clear the previous record's draft/form state so the
  // new detail page cannot inherit stale values or remain blocked by the old
  // draftLoaded flag.
  useEffect(() => {
    setDraftLoaded(false)
    setFormData({})
    setOriginalFormData({})
    setError(null)
    setConflictLatest(null)
    setConflictChoices({})
    setFieldErrors({})
    setChildFieldErrors({})
  }, [doctype, name])

  const schemaQuery = useQuery(doctypeSchemaQuery(doctype))
  const workflow = useRecordWorkflow(doctype, schemaQuery.data)

  const docQuery = useQuery({
    queryKey: ['resource', doctype, name],
    queryFn: () => fetchDocument(doctype, name),
    enabled: !creating && schemaQuery.isSuccess && !isOwnerControlledDocType(schemaQuery.data.doctype),
  })

  const historyQuery = useQuery({
    queryKey: ['resource-history', doctype, name],
    queryFn: () => fetchRecordHistory(doctype, name),
    enabled: Boolean(docQuery.data),
    staleTime: 30_000,
  })
  const historyActors = useMemo(
    () => [...new Set((historyQuery.data || []).map((entry) => entry.actor).filter(Boolean))],
    [historyQuery.data],
  )
  const historyUsersQuery = useQuery({
    queryKey: ['user-directory', getSitePrefix(), 'record-history', historyActors],
    queryFn: () => fetchUserDirectoryByNames(historyActors),
    enabled: historyActors.length > 0,
    staleTime: 60_000,
    retry: false,
  })
  const historyUserLabels = useMemo(
    () => new Map((historyUsersQuery.data || []).map((user) => [user.name, user.full_name || user.email || user.name])),
    [historyUsersQuery.data],
  )

  const dt: DocType | undefined = schemaQuery.data?.doctype
  const displayName = dt ? humanizeIdentifier(dt.name) : ''
  const titleField = dt?.fields?.find((field) => field.fieldname === dt.title_field)
  // A Link title holds another record's ID (a sales order's customer), so the record's own name reads better.
  const titleIsReference = titleField?.fieldtype === 'Link' || titleField?.fieldtype === 'Dynamic Link'
  const recordTitle = dt?.title_field && !titleIsReference && formData[dt.title_field] != null && formData[dt.title_field] !== ''
    ? formatRecordHistoryValue(formData[dt.title_field], titleField?.fieldtype || '', currency)
    : name
  const perms = schemaQuery.data?.permissions
  const canWrite = perms?.write ?? false
  const fields = useMemo(
    () => dt?.fields?.filter((f: Field) => !isLayoutField(f.fieldtype)) ?? [],
    [dt],
  )
  // The Currency list is read only to default a new record's currency field, so a form without one skips it.
  const currencyDefault = useTenantCurrencyDefault(creating && fields.some(isCurrencyCodeField) ? siteSettings?.currency : undefined)
  const layoutFields = dt?.fields ?? []
  const sections = useMemo(() => buildFormSections(layoutFields), [layoutFields])
  const hasSections = sections.length > 1
  const tableFields = useMemo(() => fields.filter((field) => field.fieldtype === 'Table'), [fields])
  const readsChildSchemas = dt ? !isOwnerControlledDocType(dt) : false
  const childSchemaQueries = useQueries({
    queries: tableFields.map((field) => ({
      ...doctypeSchemaQuery(field.options),
      // A published page reads its rows through the catalog, never through child DocType schemas
      // (which an actor may not be allowed to inspect).
      enabled: Boolean(field.options) && readsChildSchemas,
      // A refusal is the answer ("no schema"), not a glitch worth asking again.
      retry: (failures: number, cause: Error) => failures < 1 && !(cause instanceof UndakitApiError && cause.status === 403),
    })),
  })

  useEffect(() => {
    if (fields.length === 0 || draftLoaded || currencyDefault.pending) return
    if (creating ? !dt : !docQuery.data) return
    let cancelled = false

    void (async () => {
      const draftScope = creating ? { doctype } : { doctype, name }
      const draft = await loadDocumentDraft<Record<string, unknown>>(draftScope)
      if (cancelled) return
      const base = creating
        ? { ...withWorkflowStart(fields, applyTenantCurrencyDefaults(fields, buildDefaultFormData(fields), currencyDefault.code), workflow), ...createDefaults }
        : docQuery.data as Record<string, unknown>
      const merged = draft?.value ? { ...base, ...editableDraftValues(fields, draft.value) } : base
      const initialData = applyComputedFields(fields, merged)
      setFormData(initialData)
      // A new record has no saved state, so every value stays a change and Save is always available.
      if (!creating) setOriginalFormData(initialData)
      setDraftLoaded(true)
    })()

    return () => {
      cancelled = true
    }
  }, [creating, createDefaults, dt, docQuery.data, fields, draftLoaded, doctype, name, workflow, currencyDefault.code, currencyDefault.pending])

  useEffect(() => {
    if (!draftLoaded) return
    const timer = window.setTimeout(() => {
      if (Object.keys(formData).length === 0) return
      const scope = creating ? { doctype } : { doctype, name }
      const values = creating ? formData : changedDraftValues(fields, formData, originalFormData)
      void saveDocumentDraft(scope, values).then(() => {
        setDraftStorageError(null)
      }).catch((cause: unknown) => {
        setDraftStorageError(cause instanceof DraftPersistenceError ? cause.message : 'The draft could not be saved in this browser.')
      })
    }, 350)
    return () => window.clearTimeout(timer)
  }, [creating, doctype, fields, formData, originalFormData, draftLoaded, name])

  const handleRowsChange = (fieldname: string, rows: Record<string, any>[]) => {
    setFormData((prev) => applyComputedFields(fields, { ...prev, [fieldname]: rows }))
    setChildFieldErrors((prev) => ({ ...prev, [fieldname]: {} }))
    setFieldErrors((prev) => { if (!prev[fieldname]) return prev; const next = { ...prev }; delete next[fieldname]; return next })
  }

  const scrollToSection = (id: string) => {
    document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }

  const handleFieldChange = (fieldname: string, value: any) => {
    setFieldErrors((prev) => { if (!prev[fieldname]) return prev; const next = { ...prev }; delete next[fieldname]; return next })
    setFormData((prev) => {
      const updated = applyComputedFields(fields, { ...prev, [fieldname]: value })
      const changedField = fields.find((f: Field) => f.fieldname === fieldname)
      if (changedField && (changedField.fieldtype === 'Link' || changedField.fieldtype === 'Dynamic Link') && value) {
        const targetDoctype = changedField.options
        const linkedFields = fields.filter((f: Field) => f.linked_field?.startsWith(fieldname + '.'))
        if (linkedFields.length > 0 && targetDoctype) {
          fetchDocument(targetDoctype, value).then((doc) => {
              setFormData((prev2) => {
                const withLinked = { ...prev2 }
                for (const lf of linkedFields) {
                  const sourceField = lf.linked_field!.split('.')[1]
                  if (doc[sourceField] !== undefined) {
                    withLinked[lf.fieldname] = doc[sourceField]
                  }
                }
                return applyComputedFields(fields, withLinked)
              })
            }).catch(() => {})
        }
      }
      return updated
    })
  }

  const handleSave = async () => {
    if (!isDirty) return
    const candidateData = { ...formData }
    for (const [tableIndex, tableField] of tableFields.entries()) {
      const schemaResult = childSchemaQueries[tableIndex]
      if (!schemaResult?.data?.doctype) {
        setError(`Could not load the ${tableField.label.toLowerCase()} field definitions. Try again before saving.`)
        return
      }
      const childFields = schemaResult.data.doctype.fields.filter((field) => !['Section Break', 'Column Break', 'Heading', 'Table'].includes(field.fieldtype))
      const rows = Array.isArray(candidateData[tableField.fieldname]) ? candidateData[tableField.fieldname] as Record<string, any>[] : []
      candidateData[tableField.fieldname] = rows.map((row) => {
        const calculated = applyComputedFields(childFields, row)
        for (const childField of childFields.filter((field) => field.computed)) {
          const missingInput = findDependencies(childField.computed || '').some((dependency) => row[dependency] === null || row[dependency] === undefined || row[dependency] === '')
          if (missingInput) calculated[childField.fieldname] = ''
        }
        return calculated
      })
    }
    const saveData = applyComputedFields(fields, candidateData)
    setFormData(saveData)
    const missing = fields.filter((field) => isFieldVisible(field, saveData) && isFieldRequired(field, saveData) && (() => {
      const value = saveData[field.fieldname]
      return value === null || value === undefined || value === '' || (field.fieldtype === 'Table' && (!Array.isArray(value) || value.length === 0))
    })())
    if (missing.length) {
      setFieldErrors(Object.fromEntries(missing.map((field) => [field.fieldname, field.fieldtype === 'Table' ? `Add at least one ${field.label.toLowerCase()} row.` : `${field.label} is required.`])))
      setError(null) // the form's own list names the highlighted fields
      document.getElementById(`field-${missing[0].fieldname}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' })
      document.querySelector<HTMLElement>(`#field-${missing[0].fieldname} input, #field-${missing[0].fieldname} select, #field-${missing[0].fieldname} button`)?.focus()
      return
    }
    const parentConstraintErrors = Object.fromEntries(fields.flatMap((field) => {
      if (!isFieldVisible(field, formData)) return []
      const message = getFieldConstraintHint(field, saveData[field.fieldname], saveData)
      return message ? [[field.fieldname, message]] : []
    }))
    if (Object.keys(parentConstraintErrors).length) {
      setFieldErrors(parentConstraintErrors)
      setError(null) // the form's own list names the highlighted fields
      const firstField = Object.keys(parentConstraintErrors)[0]
      document.getElementById(`field-${firstField}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' })
      document.querySelector<HTMLElement>(`#field-${firstField} input, #field-${firstField} select, #field-${firstField} button`)?.focus()
      return
    }
    const nextChildErrors: typeof childFieldErrors = {}
    for (const [tableIndex, tableField] of tableFields.entries()) {
      const schemaResult = childSchemaQueries[tableIndex]
      if (!schemaResult?.data?.doctype) {
        setError(`Could not load the ${tableField.label.toLowerCase()} field definitions. Try again before saving.`)
        return
      }
      const childFields = schemaResult.data.doctype.fields.filter((field) => !['Section Break', 'Column Break', 'Heading', 'Table'].includes(field.fieldtype))
      const rows = Array.isArray(saveData[tableField.fieldname]) ? saveData[tableField.fieldname] as Record<string, any>[] : []
      rows.forEach((row, rowIndex) => {
        for (const childField of childFields) {
          if (!isFieldVisible(childField, row)) continue
          const value = row[childField.fieldname]
          const message = isFieldRequired(childField, row) && (value === null || value === undefined || value === '')
            ? `${childField.label} is required.`
            : getFieldConstraintHint(childField, value, row)
          if (message) {
            nextChildErrors[tableField.fieldname] ??= {}
            nextChildErrors[tableField.fieldname][rowIndex] ??= {}
            nextChildErrors[tableField.fieldname][rowIndex][childField.fieldname] = message
          }
        }
      })
    }
    setChildFieldErrors(nextChildErrors)
    const invalidTable = tableFields.find((field) => Object.keys(nextChildErrors[field.fieldname] ?? {}).length > 0)
    if (invalidTable) {
      setError('Review the highlighted line item fields before saving this record.')
      const [rowIndex, rowErrors] = Object.entries(nextChildErrors[invalidTable.fieldname])[0] ?? []
      const firstFieldName = rowErrors ? Object.keys(rowErrors)[0] : ''
      document.querySelector<HTMLElement>(`#field-${invalidTable.fieldname} [data-row-index="${rowIndex}"] [data-fieldname="${firstFieldName}"] input, #field-${invalidTable.fieldname} [data-row-index="${rowIndex}"] [data-fieldname="${firstFieldName}"] select`)?.focus()
      document.getElementById(`field-${invalidTable.fieldname}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' })
      return
    }
    setSaving(true)
    setError(null)
    setFieldErrors({})
    try {
      const created = creating ? await createDocument(doctype, saveData) : null
      if (!creating) await updateDocument(doctype, name, saveData)
      if (!creating) queryClient.invalidateQueries({ queryKey: ['resource', doctype, name] })
      queryClient.invalidateQueries({ queryKey: ['resource', doctype] })
      queryClient.invalidateQueries({ queryKey: ['manifest-resource'] })
      let cleanupError: string | null = null
      try {
        await clearDocumentDraft(creating ? { doctype } : { doctype, name })
      } catch (cause) {
        cleanupError = cause instanceof DraftPersistenceError ? cause.message : 'The saved browser draft could not be cleared.'
      }
      toast.show({ message: creating ? `${dt?.name || doctype} created` : `${dt?.name || doctype} ${name} saved` })
      if (cleanupError) toast.show({ message: cleanupError })
      if (created) onCreated?.(String(created.name))
      else onSaved?.()
    } catch (cause) {
      const err = cause instanceof UndakitApiError ? cause : undefined
      const msg = err ? firstFailureMessage(err) || 'Failed to save' : (cause instanceof Error && cause.message) || 'Failed to save'
      const validation = err && err.fields.length > 0 ? mapValidationEntries(err.fields, doctype, fields) : undefined
      // A 409 that names a field (a value already used elsewhere) is a field
      // error; only a 409 without one means someone else changed the record.
      const editConflict = err?.status === 409 && !validation && !creating
      if (editConflict) {
        const latest = await docQuery.refetch()
        if (latest.data) {
          setConflictLatest(latest.data)
          const collisions = fields.filter((field: Field) =>
            stableSerialize(latest.data[field.fieldname]) !== stableSerialize(originalFormData[field.fieldname]) &&
            stableSerialize(latest.data[field.fieldname]) !== stableSerialize(formData[field.fieldname]),
          )
          setConflictChoices(Object.fromEntries(collisions.map((field: Field) => [field.fieldname, 'mine'])))
          setError(null)
          toast.show({ message: 'This record changed while you were editing. Review the differences before saving again.' })
        } else {
          setError('This record changed while you were editing, and the latest version could not be loaded. Your edits are still here; retry loading before saving again.')
        }
      } else if (validation) {
        setFieldErrors(validation.fieldErrors)
        // The form already lists the highlighted fields; a banner adds only
        // messages about the whole record.
        setError(validation.recordMessages.length > 0 ? validationSummary(validation.recordMessages) : null)
      } else {
        setError(msg)
        if (err?.field) setFieldErrors({ [err.field]: msg })
      }
      if (!editConflict) toast.show({ message: msg })
    } finally {
      setSaving(false)
    }
  }

  const statusField = dt?.fields.find(
    (f: Field) => f.fieldname === (workflow?.state_field || 'status'),
  )
  const statusValue = statusField ? formData[statusField.fieldname] : null
  const statusLabel = statusValue || `Draft (${docQuery.data?.doc_status})`
  const isDirty = stableSerialize(formData) !== stableSerialize(originalFormData)
  const canCreate = schemaQuery.data?.permissions?.create ?? false
  const changedFields = fields.filter((field: Field) =>
    stableSerialize(formData[field.fieldname]) !== stableSerialize(originalFormData[field.fieldname]),
  )
  const collidingFields = conflictLatest ? changedFields.filter((field: Field) =>
    stableSerialize(conflictLatest[field.fieldname]) !== stableSerialize(originalFormData[field.fieldname]) &&
    stableSerialize(conflictLatest[field.fieldname]) !== stableSerialize(formData[field.fieldname]),
  ) : []
  const mergeLatestChanges = () => {
    if (!conflictLatest) return
    const merged = { ...conflictLatest }
    for (const field of changedFields) {
      if (conflictChoices[field.fieldname] !== 'latest') merged[field.fieldname] = formData[field.fieldname]
    }
    setOriginalFormData(conflictLatest)
    setFormData(merged)
    setConflictLatest(null)
    setConflictChoices({})
    setError(null)
  }


  // Drops the unsaved edits: the form returns to the saved record and the browser draft is cleared.
  const discardEdits = () => {
    const saved = docQuery.data as Record<string, unknown> | undefined
    if (!saved) return
    const restored = applyComputedFields(fields, saved)
    setFormData(restored)
    setOriginalFormData(restored)
    setFieldErrors({})
    setChildFieldErrors({})
    setError(null)
    setConflictLatest(null)
    setConflictChoices({})
    clearDocumentDraft({ doctype, name }).catch((cause: unknown) => {
      toast.show({ message: cause instanceof DraftPersistenceError ? cause.message : 'The saved browser draft could not be cleared.' })
    })
  }

  // Runs a workflow transition by writing the state field, as the list's bulk menu does. The version defaults to the
  // loaded one; pass the saved record's _version to chain a second move (undo) before the query refetches.
  // Moves the record through its configured status action; the Engine refuses a
  // plain write to a workflow-managed status.
  const transitionTo = async (target: string) => {
    const stateField = workflow?.state_field || 'status'
    const from = String(docQuery.data?.[stateField] ?? '')
    const saved = await moveRecordStatus({ doctype, name, workflow, from, to: target })
    queryClient.invalidateQueries({ queryKey: ['resource', doctype, name] })
    queryClient.invalidateQueries({ queryKey: ['resource', doctype] })
    queryClient.invalidateQueries({ queryKey: ['manifest-resource'] })
    return saved
  }

  return {
    workflow,
    transitionTo,
    discardEdits,
    canCreate,
    saving,
    setSaving,
    error,
    setError,
    conflictLatest,
    setConflictLatest,
    conflictChoices,
    setConflictChoices,
    fieldErrors,
    setFieldErrors,
    childFieldErrors,
    setChildFieldErrors,
    formData,
    setFormData,
    originalFormData,
    setOriginalFormData,
    draftLoaded,
    setDraftLoaded,
    draftStorageError,
    setDraftStorageError,
    currency,
    currencyPrecision: siteSettings?.currency_precision,
    schemaQuery,
    docQuery,
    historyQuery,
    historyActors,
    historyUsersQuery,
    historyUserLabels,
    dt,
    displayName,
    titleField,
    titleIsReference,
    recordTitle,
    perms,
    canWrite,
    fields,
    layoutFields,
    sections,
    hasSections,
    tableFields,
    readsChildSchemas,
    childSchemaQueries,
    // The form waits for every child table, so it appears once, whole.
    childSchemasLoading: childSchemaQueries.some((query) => query.isLoading),
    handleRowsChange,
    scrollToSection,
    handleFieldChange,
    handleSave,
    statusField,
    statusValue,
    statusLabel,
    isDirty,
    changedFields,
    collidingFields,
    mergeLatestChanges,
  }
}
