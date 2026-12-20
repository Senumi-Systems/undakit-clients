import { api, UndakitApiError } from './client'
import type { DocType, Field } from '@/types/undakit'

/** The Engine's limits for one import file (api/import_csv.go). Excel is not read. */
export const IMPORT_MAX_ROWS = 5000
export const IMPORT_MAX_BYTES = 5 << 20

const LAYOUT_TYPES = new Set(['Section Break', 'Column Break', 'Tab Break', 'Table'])

/** Fields a CSV column can be mapped to: everything that stores a value. */
export function mappableFields(fields: Field[]): Field[] {
  return fields.filter((f) => !LAYOUT_TYPES.has(f.fieldtype))
}

/** Names the first few fields of a DocType, from config, as the choice card's sentence. */
export function importFieldHint(dt: DocType, count = 4): string {
  return mappableFields(dt.fields).slice(0, count).map((f) => f.label || f.fieldname).join(', ')
}

/** Plain text when a file cannot be sent, or null. The Engine checks the row count itself. */
export function importFileProblem(file: { name: string; size: number }): string | null {
  if (!/\.csv$/i.test(file.name)) return 'Choose a CSV file. Excel (.xlsx) files are not read yet; save the sheet as CSV first.'
  if (file.size > IMPORT_MAX_BYTES) return 'This file is larger than 5 MB.'
  return null
}

export interface ImportRowResult {
  row: number
  ok: boolean
  receipt_ref?: string
  error?: { code?: string; message?: string; details?: { field?: string } }
}

export interface ImportReport {
  import_id: string
  total: number
  succeeded: number
  failed: number
  dry_run: boolean
  rows: ImportRowResult[]
}

/** Maps CSV header name -> DocType fieldname. */
export type ImportMapping = Record<string, string>

/** Reads the header row, honouring a UTF-8 BOM, quotes, and "," or ";" delimiters (as the Engine does). */
export function parseCsvHeader(text: string): string[] {
  const line = (text.charCodeAt(0) === 0xfeff ? text.slice(1) : text).split(/\r?\n/, 1)[0] ?? ''
  const delim = (line.match(/;/g)?.length ?? 0) > (line.match(/,/g)?.length ?? 0) ? ';' : ','
  const out: string[] = []
  let cur = ''
  let quoted = false
  for (let i = 0; i < line.length; i++) {
    const ch = line[i]
    if (quoted) {
      if (ch === '"' && line[i + 1] === '"') { cur += '"'; i++ } else if (ch === '"') quoted = false
      else cur += ch
    } else if (ch === '"') quoted = true
    else if (ch === delim) { out.push(cur.trim()); cur = '' }
    else cur += ch
  }
  out.push(cur.trim())
  return out.filter(Boolean)
}

/** Guesses fieldname for each column by matching fieldname or label, case-insensitively. */
export function suggestMapping(header: string[], fields: { fieldname: string; label?: string }[]): ImportMapping {
  const norm = (v: string) => v.toLowerCase().replace(/[^a-z0-9]/g, '')
  const out: ImportMapping = {}
  for (const col of header) {
    const hit = fields.find((f) => norm(f.fieldname) === norm(col) || (f.label && norm(f.label) === norm(col)))
    if (hit) out[col] = hit.fieldname
  }
  return out
}

export interface ImportRun {
  doctype: string
  file: File
  mapping: ImportMapping
  importId: string
  /** true validates only; false creates or updates records. */
  dryRun: boolean
  /** Mapped fields that identify a record already in the DocType. A match is updated instead of added. */
  keyFields?: string[]
}

/** Runs the import. The Engine never stops at a bad row: valid rows are written, the rest are reported. */
export function runCsvImport(run: ImportRun, signal?: AbortSignal): Promise<ImportReport> {
  const target = run.keyFields?.length ? { doctype: run.doctype, key_fields: run.keyFields } : { doctype: run.doctype }
  const form = new FormData()
  form.append('spec', JSON.stringify({ import_id: run.importId, target, mapping: run.mapping, dry_run: run.dryRun }))
  form.append('file', run.file)
  return api.postForm<ImportReport>('/api/v1/import', form, signal)
}

export const previewCsvImport = (doctype: string, file: File, mapping: ImportMapping, importId: string, signal?: AbortSignal) =>
  runCsvImport({ doctype, file, mapping, importId, dryRun: true }, signal)

/** Required fields no CSV column is mapped to. The Engine would fail every row without them. */
export function missingRequiredFields(fields: Field[], mapping: ImportMapping): Field[] {
  const mapped = new Set(Object.values(mapping))
  return mappableFields(fields).filter((f) => f.reqd && !mapped.has(f.fieldname))
}

/** The first mapped field that is unique in the DocType: the key a duplicate is matched on, if any. */
export function duplicateKeyField(fields: Field[], mapping: ImportMapping): Field | undefined {
  const mapped = new Set(Object.values(mapping))
  return mappableFields(fields).find((f) => f.unique && mapped.has(f.fieldname))
}

/**
 * Mirrors the Engine rule: child tables are never targets, and a module-owned DocType is a record
 * target unless its ownership mode is commands_only (empty counts as crud).
 */
export function splitImportTargets(doctypes: DocType[]): { importable: DocType[]; operationOnly: DocType[] } {
  const roots = doctypes.filter((d) => !d.is_child_table)
  const operationOnly = (d: DocType) => !!d.module_owner_id && d.module_ownership_mode === 'commands_only'
  return { importable: roots.filter((d) => !operationOnly(d)), operationOnly: roots.filter(operationOnly) }
}

/** The Engine reports link failures as code `import.link_*`, or as that prefix of a validation message. */
export function linkRowKind(row: ImportRowResult): 'unresolved' | 'ambiguous' | undefined {
  const hit = [row.error?.code, row.error?.message].map((v) => /import\.link_(unresolved|ambiguous)/.exec(v ?? '')?.[1]).find(Boolean)
  return hit === 'unresolved' || hit === 'ambiguous' ? hit : undefined
}

/**
 * Plain text for one failed row. Link labels the Engine could not resolve name the CSV column and the
 * value; every other row error keeps the Engine message. `mapping` turns the reported field back into its column.
 */
export function describeRowError(row: ImportRowResult, mapping: ImportMapping = {}): string {
  const message = row.error?.message ?? ''
  const kind = linkRowKind(row)
  const field = row.error?.details?.field
  const column = (field && Object.keys(mapping).find((c) => mapping[c] === field)) || field || 'Link'
  const value = /"((?:[^"\\]|\\.)*)"/.exec(message)?.[1]
  if (kind === 'unresolved' && value !== undefined) {
    const target = /no (.+?) named "/.exec(message)?.[1]
    return `${column} "${value}" was not found. Import ${target ? `${target} records` : 'the linked records'} first.`
  }
  if (kind === 'ambiguous' && value !== undefined) return `Several records are titled "${value}" (${column}). Use the record name.`
  return message || 'Failed'
}

/** Plain text for a failed import request (the 403 and operation-only cases get their own copy). */
export function describeImportError(error: unknown, doctype: string): string {
  if (!(error instanceof UndakitApiError)) return error instanceof Error ? error.message : 'The import could not be completed.'
  if (error.status === 403) return `You need permission to create and import ${doctype} records.`
  if (error.code === 'import.target_owned') return `${doctype} records are changed through operations, not record imports.`
  return error.message
}
