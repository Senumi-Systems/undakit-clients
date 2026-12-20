import { useState, useEffect, useRef, useCallback } from 'react'
import { doctypeSchemaQuery } from '@/lib/api/doctype-schema'
import type { KeyboardEventHandler } from 'react'
import { useQuery } from '@tanstack/react-query'
import { fetchDocument, fetchList } from '@/lib/api/resources'
import { api } from '@/lib/api/client'
import type { ApplicationCatalog } from '@/generated/engine-v2'
import { businessReferenceKey, decodeBusinessReference, findReferenceLookup } from '@/lib/business-reference'
import { Input, Label } from '@/components/views/StudioPrimitives'
import { Combobox } from '@/components/ui/combobox'
import { cn } from '@/lib/utils'
import { formatCurrency, useSiteSettings } from '@/lib/site-settings'
import type { Field, Document } from '@/types/undakit'
import { linkPickerDisplayFields, linkPickerSearchParams } from './link-search'

interface LinkFieldProps {
  field: Field
  value: any
  onChange: (fieldname: string, value: any) => void
  disabled: boolean
  error?: string
  compact?: boolean
  /** Grid-cell mode: the column header is the visible label; the control keeps it as an accessible name. */
  hideLabel?: boolean
  catalog?: ApplicationCatalog | null
  onInputRef?: (input: HTMLInputElement | null) => void
  onKeyDown?: KeyboardEventHandler<HTMLInputElement>
}

function rowObjects(value: unknown): Record<string, unknown>[] {
  if (!Array.isArray(value)) throw new TypeError('Published reference lookup must return a row array')
  return value.map((row) => {
    if (!row || typeof row !== 'object' || Array.isArray(row)) throw new TypeError('Published reference lookup returned an invalid row')
    return row as Record<string, unknown>
  })
}

export function LinkField({ field, value, onChange, disabled, error, compact, hideLabel, catalog, onInputRef, onKeyDown }: LinkFieldProps) {
  const targetDoctype = field.options
  const referenceRule = field.reference_rule
  const referenceMode = referenceRule?.kind === 'published_business_ref'
  const lookup = referenceMode && referenceRule ? findReferenceLookup(catalog, referenceRule) : undefined
  const settings = useSiteSettings()
  const currency = settings.data?.currency || 'KES'
  const [search, setSearch] = useState('')
  const [serverResults, setServerResults] = useState<Document[]>([])
  const [selectedDocument, setSelectedDocument] = useState<Document | null>(null)
  const [isSearching, setIsSearching] = useState(false)
  // The option list loads when the field first opens, not when the form mounts.
  const [opened, setOpened] = useState(false)
  const searchTimeout = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const searchRequest = useRef(0)
  const inputId = `field-${field.fieldname}`

  // Owner-controlled references resolve through the owning module's published
  // lookup, never through the generic resource API.
  const schemaQuery = useQuery({
    ...doctypeSchemaQuery(targetDoctype),
    enabled: !!targetDoctype && !referenceMode,
  })

  const titleField = schemaQuery.data?.doctype?.title_field || 'name'
  const displayFields = linkPickerDisplayFields(schemaQuery.data?.doctype)

  const publishedRows = useCallback(async (term: string): Promise<Document[]> => {
    if (!catalog || !lookup?.reference_lookup) return []
    const reference = lookup.reference_lookup
    const result = await api.forBusinessScope(catalog.business_scope).executePublishedQuery(lookup, { [reference.search_field]: term }, '', lookup.page_limit)
    return rowObjects(result.data).map((row) => ({ ...row, name: businessReferenceKey(row[reference.value_field], catalog, reference.resource_type) } as Document))
  }, [catalog, lookup])

  const listQuery = useQuery({
    queryKey: referenceMode
      ? ['published-reference', catalog?.business_scope, catalog?.revision, lookup?.owner_module_id, lookup?.name]
      : ['resource', targetDoctype, 'linkfield', displayFields.join(',')],
    queryFn: async (): Promise<Document[]> => referenceMode
      ? publishedRows('')
      : (await fetchList(targetDoctype!, { limit: 50, fields: displayFields })).data,
    // A published reference has no single-record read, so a set value still loads the list for its label.
    enabled: (opened || (referenceMode && Boolean(value))) && (referenceMode ? Boolean(catalog && lookup) : !!targetDoctype),
    staleTime: 30_000,
  })

  const candidates: Document[] = listQuery.data ?? []

  const doServerSearch = useCallback(
    async (term: string) => {
      if (term.length < 2 || (!targetDoctype && !lookup)) return
      const request = ++searchRequest.current
      setIsSearching(true)
      try {
        const rows = referenceMode
          ? await publishedRows(term)
          : (await fetchList(targetDoctype!, linkPickerSearchParams(term, displayFields))).data ?? []
        if (request === searchRequest.current) setServerResults(rows)
      } catch {
        if (request === searchRequest.current) setServerResults([])
      } finally {
        if (request === searchRequest.current) setIsSearching(false)
      }
    },
    [targetDoctype, lookup, referenceMode, publishedRows, displayFields.join(',')],
  )

  useEffect(() => {
    // Invalidate an in-flight result as soon as the input changes, rather
    // than allowing it to flash during the next debounce interval.
    searchRequest.current++
    setServerResults([])
    setIsSearching(search.trim().length >= 2)
    if (searchTimeout.current) clearTimeout(searchTimeout.current)
    searchTimeout.current = setTimeout(() => {
      if (search.trim().length >= 2) {
        doServerSearch(search.trim())
      } else {
        searchRequest.current++
        setServerResults([])
        setIsSearching(false)
      }
    }, 150)
    return () => { if (searchTimeout.current) clearTimeout(searchTimeout.current) }
  }, [search, doServerSearch])

  const allResults = [...candidates, ...serverResults].filter(
    (d, i, arr) => arr.findIndex((x) => x.name === d.name) === i,
  )

  // Resolve pre-filled generic links whose records are outside the first page.
  const selectedDocumentQuery = useQuery({
    queryKey: ['resource', targetDoctype, value, 'linkfield-selected'],
    queryFn: () => fetchDocument(targetDoctype!, String(value)),
    enabled: Boolean(!referenceMode && targetDoctype && value && !allResults.some((doc) => doc.name === String(value))),
    staleTime: 60_000,
    retry: false,
  })

  // Typed searches are matched and authorized in Engine before pagination.
  // Do not filter or append the partial first-page cache on the client.
  const filtered = search.trim().length >= 2 ? serverResults : search.length > 0 ? [] : allResults.slice(0, 20)

  const labelOf = (doc: Document) => String(
    (referenceMode && lookup?.reference_lookup ? doc[lookup.reference_lookup.label_field] : doc[titleField]) ?? '',
  )
  const currentValueKey = referenceMode && catalog && lookup?.reference_lookup && value
    ? (() => { try { return businessReferenceKey(value, catalog, lookup.reference_lookup!.resource_type) } catch { return '' } })()
    : value
  const currentDoc = allResults.find((d) => d.name === currentValueKey)
    || (selectedDocument?.name === currentValueKey ? selectedDocument : undefined)
    || (referenceMode ? undefined : selectedDocumentQuery.data)
  const currentLabel = currentDoc ? labelOf(currentDoc) : ''
  const displayValue = currentDoc
    ? referenceMode
      ? currentLabel || currentDoc.name
      : currentLabel && currentLabel !== currentDoc.name ? `${currentLabel} — ${currentDoc.name}` : currentDoc.name
    : referenceMode && value && typeof value === 'object' ? `${value.id} (${value.provider_id})` : (value || '')
  const previewFields = !referenceMode && currentDoc && schemaQuery.data?.doctype?.fields
    ? schemaQuery.data.doctype.fields
      .filter((candidate) => candidate.in_list_view && !candidate.hidden && candidate.fieldname !== titleField && candidate.fieldname !== 'name' && !['Table', 'JSON', 'Password', 'Section Break', 'Column Break', 'Heading'].includes(candidate.fieldtype) && currentDoc[candidate.fieldname] != null && currentDoc[candidate.fieldname] !== '')
      .sort((left, right) => {
        const score = (item: typeof left) => item.fieldtype === 'Currency' ? 0 : /stock|quantity|qty|available|count/i.test(`${item.fieldname} ${item.label}`) ? 1 : 2
        return score(left) - score(right)
      })
      .slice(0, 2)
    : []

  function selectDocument(doc: Document) {
    const selectedValue = referenceMode && lookup?.reference_lookup && catalog
      ? decodeBusinessReference(doc[lookup.reference_lookup.value_field], catalog, lookup.reference_lookup.resource_type)
      : doc.name
    onChange(field.fieldname, selectedValue)
    setSelectedDocument(doc)
    setSearch('')
  }

  const listStatus = listQuery.isLoading ? 'Loading...' : isSearching ? 'Searching...' : search.trim().length >= 2 ? 'No results.' : 'Type to search...'

  if (referenceMode && (!catalog || !lookup?.reference_lookup)) {
    return (
      <div className="space-y-1.5">
        <Label className={hideLabel ? 'sr-only' : undefined}>{field.label}</Label>
        <p role="alert" className="text-sm text-destructive">No authorized published lookup is available for {referenceRule.resource_type}.</p>
      </div>
    )
  }
  if (!targetDoctype && !referenceMode) {
    return (
      <div className="space-y-1.5">
        <Label className={hideLabel ? 'sr-only' : undefined}>{field.label}</Label>
        <Input
          value={value ?? ''}
          onChange={(e) => onChange(field.fieldname, e.target.value)}
          disabled={disabled}
        />
      </div>
    )
  }

  return (
    <div className={hideLabel ? undefined : 'space-y-1.5'}>
      <Label htmlFor={inputId} className={cn(field.bold ? 'font-semibold' : '', compact && 'text-sm', hideLabel && 'sr-only')}>
        {field.label}{field.reqd && (hideLabel ? ', required' : <span className="ml-1 font-normal">(required)</span>)}
      </Label>

      <Combobox
        id={inputId}
        label={field.label}
        options={filtered.map((doc) => {
          const rowLabel = labelOf(doc) || doc.name
          return { value: doc.name, label: rowLabel, detail: !referenceMode && rowLabel !== doc.name ? `ID: ${doc.name}` : undefined }
        })}
        displayValue={displayValue}
        query={search}
        onQueryChange={setSearch}
        onOpen={() => { setOpened(true) }}
        onSelect={(option) => {
          const doc = filtered.find((candidate) => candidate.name === option.value)
          if (doc) selectDocument(doc)
        }}
        onClear={value ? () => { onChange(field.fieldname, ''); setSearch(''); setSelectedDocument(null) } : undefined}
        placeholder={hideLabel ? 'Search…' : compact ? field.label : `Search ${targetDoctype || referenceRule?.resource_type}...`}
        status={listStatus}
        loading={isSearching || listQuery.isLoading}
        disabled={disabled}
        invalid={Boolean(error)}
        onKeyDown={onKeyDown}
        inputRef={onInputRef}
        compact={compact}
      />

      {/* Compact pickers (grid cells, quick-create rows) keep the box at row height: the details show only in the open list. */}
      {!compact && value && previewFields.length > 0 && <p className="mt-1 text-xs text-muted-foreground" aria-live="polite">
        {previewFields.map((previewField, index) => <span key={previewField.fieldname}>
          {index > 0 && <span aria-hidden="true"> · </span>}{previewField.label}: {previewField.fieldtype === 'Currency' ? formatCurrency(currentDoc![previewField.fieldname], currency) : String(currentDoc![previewField.fieldname])}
        </span>)}
      </p>}

      {error && <p className={cn('text-destructive', compact ? 'text-[10px]' : 'text-xs')}>{error}</p>}
    </div>
  )
}
