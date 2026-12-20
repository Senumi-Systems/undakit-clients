import { api, UndakitApiError } from './client'

export type PrintTarget =
  | { format: string; record: string; name: string }
  | { format: string; operationRef: string; executionId: string }

export function printParams(target: PrintTarget, as: 'html' | 'pdf' | 'text'): Record<string, string> {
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

export type PrintSubject = { record: string; name: string } | { operationRef: string; executionId: string }

export interface PrintFormatMeta {
  name: string
  target: { record?: string; operation?: string }
  paper: string
  columns: number
  formats: string[]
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
