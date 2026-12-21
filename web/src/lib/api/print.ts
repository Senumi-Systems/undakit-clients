import { api, UndakitApiError } from './client'
import { decodeContract, type ConfigurationDraftResultV2 } from '@/generated/engine-v2'

export type PrintTarget =
  | { format: string; record: string; name: string }
  | { format: string; operationRef: string; executionId: string }

export function printParams(target: PrintTarget, as: 'html' | 'pdf' | 'text' | 'docx'): Record<string, string> {
  if ('record' in target) return { as, record: target.record, name: target.name }
  return { as, operation_ref: target.operationRef, execution_id: target.executionId }
}

export function printPath(target: PrintTarget): string {
  return `/api/v1/print/${encodeURIComponent(target.format)}`
}

/** Renders a print format for a record or operation receipt (reprint = same reference). */
export function fetchPrintHtml(target: PrintTarget, signal?: AbortSignal): Promise<string> {
  return api.getText(printPath(target), printParams(target, 'html'), signal)
}

/** Renders the same receipt as a PDF for sharing or saving. */
export function fetchPrintPdf(target: PrintTarget, signal?: AbortSignal): Promise<Blob> {
  return api.getBlob(printPath(target), printParams(target, 'pdf'), signal)
}

/** Renders the same print template as a Word document. */
export function fetchPrintDocx(target: PrintTarget, signal?: AbortSignal): Promise<Blob> {
  return api.getBlob(printPath(target), printParams(target, 'docx'), signal)
}

export type PrintSubject = { record: string; name: string } | { operationRef: string; executionId: string }

export interface PrintFormatMeta {
  name: string
  target: { record?: string; operation?: string }
  paper: string
  columns: number
  formats: string[]
}

export interface PrintFormatDraft {
  name: string
  for: { record: string }
  paper: 'a4' | 'thermal_58' | 'thermal_80'
  text: string
  html?: string
  docx?: { blocks: { type: 'title' | 'heading' | 'paragraph' | 'field' | 'quote' | 'divider'; text: string }[] }
}

/** Saves a pack-compatible print format in the tenant's inactive config draft. */
export async function savePrintFormatDraft(format: PrintFormatDraft): Promise<ConfigurationDraftResultV2> {
  const result = await api.post<unknown>('/api/v1/system/config/drafts', {
    proposal_id: `studio-print-format-${crypto.randomUUID()}`,
    doctypes: [],
    print_formats: [format],
  })
  return decodeContract<ConfigurationDraftResultV2>('ConfigurationDraftResultV2', result)
}

/** Lists the print formats the caller may print for a DocType or operation ref (Engine GET /api/v1/print-formats). */
export function listPrintFormats(subject: PrintSubject, signal?: AbortSignal): Promise<PrintFormatMeta[]> {
  const params = 'record' in subject ? { record: subject.record } : { operation_ref: subject.operationRef }
  return api.get<PrintFormatMeta[]>('/api/v1/print-formats', params, signal)
}

/** Binds a looked-up format name to the record or receipt being printed. */
export function toPrintTarget(format: string, subject: PrintSubject): PrintTarget {
  return 'record' in subject ? { format, ...subject } : { format, ...subject }
}

/** True when the Engine reports that no print format exists for the target. */
export function isNoPrintFormat(error: unknown): boolean {
  return error instanceof UndakitApiError && (error.status === 404 || error.code === 'print.not_configured')
}
