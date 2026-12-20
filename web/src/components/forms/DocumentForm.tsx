import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import { Loader2 } from 'lucide-react'
import { useNavigate } from '@tanstack/react-router'
import type { Field } from '@/types/undakit'
import { useQuery } from '@tanstack/react-query'
import { doctypeSchemaQuery } from '@/lib/api/doctype-schema'
import { createDocument } from '@/lib/api/resources'
import { UndakitApiError } from '@/lib/api/client'
import { firstFailureMessage, mapValidationEntries, validationSummary } from '@/lib/api/validation-errors'
import { toast } from '@/components/ui/toast'
import { useSiteSettings } from '@/lib/site-settings'
import { Alert } from '@/components/ui/alert'
import { applyTenantCurrencyDefaults, buildDefaultFormData, buildFormSections, requiredFieldError } from './form-runtime'
import { useTenantCurrencyDefault } from '@/lib/record-currency'

import { FieldRenderer } from './FieldRenderer'

export interface DocumentFormProps {
  doctype: string
  label?: string
  onCreated?: (created: Record<string, any>) => void
  disabled?: boolean
  readonly?: boolean
}

// Form pattern: one column, required and optional marked in words, validation on leaving a field
// once the first submit has happened, and an error summary whose links jump to the fields.
// TODO(design-data): forms over 8 fields without Section Break fields need section titles from config.
export function DocumentForm({ doctype, label, onCreated, disabled = false, readonly = false }: DocumentFormProps) {
  const navigate = useNavigate()
  const schemaQuery = useQuery({ ...doctypeSchemaQuery(doctype), select: (payload) => payload.doctype })
  const schema = schemaQuery.data
  const [rawFormData, setFormData] = useState<Record<string, any>>({})
  const [saving, setSaving] = useState(false)
  const [saveError, setSaveError] = useState<string | null>(null)
  const [touched, setTouched] = useState<Record<string, boolean>>({})
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({})
  const [submitted, setSubmitted] = useState(false)
  const [submitCount, setSubmitCount] = useState(0)
  const summaryRef = useRef<HTMLDivElement>(null)

  const fields = useMemo(() => schema?.fields?.filter((field) => !isLayoutField(field.fieldtype)) ?? [], [schema])
  const sections = useMemo(() => buildFormSections(schema?.fields ?? []), [schema])

  useEffect(() => {
    if (!schema) return
    setFormData(buildDefaultFormData(fields))
  }, [schema, fields])

  const tenantCurrency = useTenantCurrencyDefault(useSiteSettings().data?.currency).code
  const formData = useMemo(
    () => (Object.keys(rawFormData).length === 0 ? rawFormData : applyTenantCurrencyDefaults(fields, rawFormData, tenantCurrency)),
    [fields, rawFormData, tenantCurrency],
  )

  // Focus moves to the summary after a submit that found errors; the count is the trigger, not a focus call in the handler.
  useEffect(() => {
    if (submitCount > 0 && Object.keys(fieldErrors).length > 0) summaryRef.current?.focus()
    // Only a new submit moves focus; later edits must not steal it.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [submitCount])

  const handleFieldChange = (fieldname: string, value: any) => {
    setFormData((prev) => ({ ...prev, [fieldname]: value }))
    setFieldErrors((prev) => { if (!prev[fieldname]) return prev; const next = { ...prev }; delete next[fieldname]; return next })
  }

  // Leaving a field validates it, but only after the first submit.
  const handleFieldLeave = (field: Field) => {
    setTouched((prev) => (prev[field.fieldname] ? prev : { ...prev, [field.fieldname]: true }))
    if (!submitted) return
    const message = requiredFieldError(field, formData[field.fieldname], formData)
    setFieldErrors((prev) => {
      if (message === null) { if (!prev[field.fieldname]) return prev; const next = { ...prev }; delete next[field.fieldname]; return next }
      return { ...prev, [field.fieldname]: message }
    })
  }

  const focusField = (fieldname: string) => {
    document.getElementById(`field-${fieldname}`)?.focus()
  }

  // A refused save: field and child-table messages sit on their fields, whole-record messages go to the summary.
  const showSaveFailure = (cause: unknown) => {
    if (!(cause instanceof UndakitApiError) || cause.fields.length === 0) {
      setSaveError(cause instanceof Error && cause.message ? cause.message : 'Failed to create record')
      return
    }
    const validation = mapValidationEntries(cause.fields, doctype, fields)
    setFieldErrors(validation.fieldErrors)
    setSaveError(validation.recordMessages.length > 0 ? validationSummary(validation.recordMessages) : null)
    toast.show({ message: firstFailureMessage(cause) })
  }

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault()
    if (!schema || saving || disabled || readonly) return
    setSubmitted(true)
    setSubmitCount((count) => count + 1)
    const nextErrors: Record<string, string> = {}
    for (const field of fields) {
      const message = requiredFieldError(field, formData[field.fieldname], formData)
      if (message) nextErrors[field.fieldname] = message
    }
    setFieldErrors(nextErrors)
    setTouched((prev) => ({ ...prev, ...Object.fromEntries(fields.map((field) => [field.fieldname, true])) }))
    if (Object.keys(nextErrors).length > 0) return
    setSaving(true)
    setSaveError(null)
    try {
      const created = await createDocument(doctype, formData)
      onCreated?.(created)
      if (created?.name) {
        navigate({ to: '/workspace/$doctype/$name', params: { doctype, name: created.name } })
      }
    } catch (cause) {
      showSaveFailure(cause)
    } finally {
      setSaving(false)
    }
  }

  if (schemaQuery.isPending) {
    return <div className="rounded-2xl border p-6 text-sm text-muted-foreground">Loading form…</div>
  }

  if (schemaQuery.isError) {
    return <div className="rounded-2xl border border-destructive/40 bg-destructive/5 p-6 text-sm text-destructive">{schemaQuery.error.message}</div>
  }

  if (!schema) {
    return <div className="rounded-2xl border border-dashed p-6 text-sm text-muted-foreground">No schema found for {doctype}.</div>
  }

  const errorFields = fields.filter((field) => fieldErrors[field.fieldname])
  const errorCount = errorFields.length

  return (
    <div className="min-w-0 rounded-xl border border-border/80 bg-card">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b px-4 py-3 md:px-5">
        <div>
          <h3 className="text-base font-semibold tracking-tight">{label || `New ${schema.name}`}</h3>
          <p className="mt-0.5 text-sm text-muted-foreground">Enter the details for this {schema.name.toLowerCase()}.</p>
        </div>
      </div>

      <form onSubmit={handleSubmit} noValidate className="space-y-4 px-4 py-3 md:px-5">
        {saveError && <Alert summary={saveError} />}
        {errorCount > 0 && (
          <div ref={summaryRef} tabIndex={-1} className="outline-none">
            <Alert summary={`Fix ${errorCount} ${errorCount === 1 ? 'thing' : 'things'} to save.`}>
              <ul className="m-0 list-disc pl-4">
                {errorFields.map((field) => (
                  <li key={field.fieldname}>
                    <a href={`#field-${field.fieldname}`} className="font-semibold underline underline-offset-2" onClick={(event) => { event.preventDefault(); focusField(field.fieldname) }}>
                      {fieldErrors[field.fieldname]}
                    </a>
                  </li>
                ))}
              </ul>
            </Alert>
          </div>
        )}
        {sections.map((section, index) => (
          <section key={`${section.title}-${index}`} id={`section-${index}`} className="flex flex-col gap-3.5 border-b border-border/70 pb-4 last:border-b-0 last:pb-0">
            <h4 className="text-sm font-semibold">{section.title}</h4>
            <div className="flex flex-col gap-3.5">
              {section.fields.map((field) => (
                <FormField
                  key={field.fieldname}
                  field={field}
                  value={formData[field.fieldname]}
                  onChange={handleFieldChange}
                  disabled={saving || disabled || readonly}
                  error={fieldErrors[field.fieldname]}
                  onLeave={() => handleFieldLeave(field)}
                  touched={Boolean(touched[field.fieldname])}
                  formData={formData}
                />
              ))}
            </div>
          </section>
        ))}
        <div className="flex gap-2 border-t border-border/70 pt-3">
          <button
            type="submit"
            disabled={saving || disabled || readonly}
            className="inline-flex items-center rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground disabled:cursor-not-allowed disabled:opacity-50"
          >
            {saving ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
            {saving ? 'Saving...' : 'Create'}
          </button>
        </div>
      </form>
    </div>
  )
}

function FormField({
  field,
  value,
  onChange,
  disabled,
  error,
  onLeave,
  touched,
  formData,
}: {
  field: Field
  value: any
  onChange: (fieldname: string, value: any) => void
  disabled: boolean
  error?: string
  onLeave: () => void
  touched: boolean
  formData: Record<string, any>
}) {
  return (
    <div className="contents" onBlur={onLeave}>
    <FieldRenderer
      field={field}
      value={value}
      onChange={onChange}
      disabled={disabled}
      error={error}
      touched={touched}
      formData={formData}
    />
    </div>
  )
}

function isLayoutField(fieldtype: string): boolean {
  return fieldtype === 'Section Break' || fieldtype === 'Column Break' || fieldtype === 'Heading'
}
