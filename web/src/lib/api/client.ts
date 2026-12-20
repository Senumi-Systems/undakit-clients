import type { ApiResponse, ApiErrorResponse } from '@/types/api'
import { decodeContract } from '@/generated/engine-v2'
import type { ApplicationCatalog, ApplicationCatalogOperation, ApplicationCatalogQuery, BusinessScope, ExecutePublishedOperation, OperationReceipt, PublishedQueryRequest, QueryResult } from '@/generated/engine-v2'
import { getApiErrorMessage, getApiErrorCode, getHttpErrorMessage } from './error-messages'
import { getSitePrefix, sitePath } from '../basepath'
import { loadRuntimeConfig } from '../runtime-config'
import { recordRequestFailure, recordRequestSuccess } from '../connection-state'
import { isSessionEndingPath, markSessionEnded } from '../session-state'
import { parseValidationEntries, type ValidationEntry } from './validation-errors'
import { noteConfigVersion } from '../config-version'

function getCsrfToken(): string {
  const match = document.cookie.match(/(?:^|;\s*)undakit_csrf=([^;]*)/)
  return match ? decodeURIComponent(match[1]) : ''
}

export class UndakitApiError extends Error {
  code: string
  /** The field the error is about: the one given, else the first field-level validation entry's. */
  field?: string
  /** Every validation problem the Engine listed, each with its field or child table, when it listed any. */
  fields: ValidationEntry[]
  details?: Record<string, unknown>
  status: number

  constructor(message: string, code: string, status: number, field?: string, details?: Record<string, unknown>) {
    super(message)
    this.name = 'UndakitApiError'
    this.code = code
    this.status = status
    this.fields = parseValidationEntries(details)
    this.field = field ?? this.fields.find((entry) => entry.field)?.field
    this.details = details
  }
}

interface RequestOptions {
  params?: Record<string, string | number | undefined>
  headers?: Record<string, string>
  signal?: AbortSignal
  text?: boolean
  blob?: boolean
}

async function apiRequest<T>(
  method: string,
  path: string,
  body?: unknown,
  options: RequestOptions = {},
): Promise<T> {
  const { json } = await rawApiRequest<unknown>(method, path, body, options)
  if (json === undefined) return undefined as T
  if (!json || typeof json !== 'object' || !('data' in json)) throw new TypeError('Malformed Engine response envelope')
  return (json as ApiResponse<T>).data
}

export interface ScopedUndakitApi {
  readonly businessScope: BusinessScope
  get<T>(path: string, params?: RequestOptions['params'], signal?: AbortSignal): Promise<T>
  post<T>(path: string, body?: unknown, signal?: AbortSignal): Promise<T>
  put<T>(path: string, body?: unknown, signal?: AbortSignal): Promise<T>
  delete<T>(path: string, signal?: AbortSignal): Promise<T>
  getApplicationCatalog(signal?: AbortSignal): Promise<ApplicationCatalog>
  executePublishedQuery(query: ApplicationCatalogQuery, input: unknown, cursor?: string, limit?: number, signal?: AbortSignal): Promise<QueryResult>
  executePublishedOperation(operation: ApplicationCatalogOperation, input: unknown, idempotencyKey: string, signal?: AbortSignal): Promise<OperationReceipt>
  getOperationReceipt(executionId: string, signal?: AbortSignal): Promise<OperationReceipt>
  lookupPublishedOperation(operation: ApplicationCatalogOperation, idempotencyKey: string, signal?: AbortSignal): Promise<OperationReceipt>
}

function scopedOptions(scope: BusinessScope, options: RequestOptions = {}): RequestOptions {
  const headers = { ...options.headers }
  if (scope.kind === 'legal_entity') headers['X-Undakit-Legal-Entity-ID'] = scope.legal_entity_id
  return { ...options, headers }
}

async function strictData<T>(name: string, method: string, path: string, body?: unknown, options: RequestOptions = {}): Promise<T> {
  const { json } = await rawApiRequest<unknown>(method, path, body, options)
  if (!json || typeof json !== 'object' || !('data' in json)) throw new TypeError('Malformed Engine response envelope')
  return decodeContract<T>(name, (json as ApiResponse<unknown>).data)
}

function createScopedApi(scopeValue: BusinessScope): ScopedUndakitApi {
  const scope = Object.freeze({ ...decodeContract<BusinessScope>('BusinessScope', scopeValue) }) as BusinessScope
  const withScope = (options: RequestOptions = {}) => scopedOptions(scope, options)
  const assertReceiptScope = (receipt: OperationReceipt, operationRef?: string): OperationReceipt => {
    if (receipt.business_scope.tenant_id !== scope.tenant_id || receipt.business_scope.kind !== scope.kind ||
      (scope.kind === 'legal_entity' && receipt.business_scope.kind === 'legal_entity' && receipt.business_scope.legal_entity_id !== scope.legal_entity_id) ||
      (operationRef !== undefined && receipt.operation_ref !== operationRef)) {
      throw new TypeError('Engine receipt identity does not match the requested operation scope')
    }
    return receipt
  }
  const assertQueryRoute = (query: ApplicationCatalogQuery): string => {
    const expectedRoute = `/api/v1/modules/${query.owner_module_id}/queries/${query.name}`
    if (query.route !== expectedRoute || query.page_limit < 1 || query.page_limit > 1000) {
      throw new TypeError('Published query is not a valid catalog entry')
    }
    return expectedRoute
  }
  const assertPublishedOperation = (operation: ApplicationCatalogOperation, requireAvailable = true): void => {
    if (!operation.operation_ref.trim() || (requireAvailable && operation.availability !== 'available') || !operation.input_schema.id) {
      throw new TypeError(requireAvailable ? 'Published operation is not currently available in the Engine catalog' : 'Published operation identity is invalid')
    }
  }
  const withReceipt = (path: string, body: unknown, idempotencyKey: string, signal?: AbortSignal) =>
    strictData<OperationReceipt>('OperationReceipt', 'POST', path, body, withScope({ headers: { 'Idempotency-Key': idempotencyKey }, signal }))
      .then((receipt) => assertReceiptScope(receipt))
  return Object.freeze({
    businessScope: scope,
    get: <T>(path: string, params?: RequestOptions['params'], signal?: AbortSignal) => apiRequest<T>('GET', path, undefined, withScope({ params, signal })),
    post: <T>(path: string, body?: unknown, signal?: AbortSignal) => apiRequest<T>('POST', path, body, withScope({ signal })),
    put: <T>(path: string, body?: unknown, signal?: AbortSignal) => apiRequest<T>('PUT', path, body, withScope({ signal })),
    delete: <T>(path: string, signal?: AbortSignal) => apiRequest<T>('DELETE', path, undefined, withScope({ signal })),
    getApplicationCatalog: (signal?: AbortSignal) => strictData<ApplicationCatalog>('ApplicationCatalog', 'GET', '/api/v2/modules/catalog', undefined, withScope({ signal })).then((catalog) => {
      const actual = catalog.business_scope
      if (actual.tenant_id !== scope.tenant_id || actual.kind !== scope.kind || (scope.kind === 'legal_entity' && (actual.kind !== 'legal_entity' || actual.legal_entity_id !== scope.legal_entity_id))) {
        throw new TypeError('Engine catalog scope does not match the requested business scope')
      }
      return catalog
    }),
    executePublishedQuery: (query: ApplicationCatalogQuery, input: unknown, cursor = '', limit = query.page_limit, signal?: AbortSignal) => {
      const path = assertQueryRoute(query)
      if (limit < 1 || limit > query.page_limit || cursor.length > 1024) throw new TypeError('Published query page is outside its catalog bounds')
      const request: PublishedQueryRequest = { input, cursor, limit }
      return strictData<QueryResult>('QueryResult', 'POST', path, request, withScope({ signal }))
    },
    executePublishedOperation: (operation: ApplicationCatalogOperation, input: unknown, idempotencyKey: string, signal?: AbortSignal) => {
      assertPublishedOperation(operation)
      if (!idempotencyKey.trim()) throw new TypeError('A stable idempotency key is required')
      const request: ExecutePublishedOperation = { meta: { idempotency_key: idempotencyKey }, input_schema: operation.input_schema, input }
      const encodedRef = encodeURIComponent(operation.operation_ref)
      return withReceipt(`/api/v2/modules/operations/${encodedRef}/execute`, request, idempotencyKey, signal).then((receipt) => assertReceiptScope(receipt, operation.operation_ref))
    },
    getOperationReceipt: (executionId: string, signal?: AbortSignal) => strictData<OperationReceipt>('OperationReceipt', 'GET', `/api/v2/module-executions/${encodeURIComponent(executionId)}`, undefined, withScope({ signal })).then((receipt) => assertReceiptScope(receipt)),
    lookupPublishedOperation: (operation: ApplicationCatalogOperation, idempotencyKey: string, signal?: AbortSignal) => {
      // Receipt recovery must still be available when the module is draining or
      // has lost provider availability. The server independently authorizes it.
      assertPublishedOperation(operation, false)
      if (!idempotencyKey.trim()) throw new TypeError('A stable idempotency key is required')
      return withReceipt('/api/v2/module-executions/lookup', { operation_ref: operation.operation_ref, idempotency_key: idempotencyKey }, idempotencyKey, signal).then((receipt) => assertReceiptScope(receipt, operation.operation_ref))
    },
  })
}

// Convenience methods.
export const api = {
  get<T>(path: string, params?: Record<string, string | number | undefined>, signal?: AbortSignal) {
    return apiRequest<T>('GET', path, undefined, { params, signal })
  },
  // Fetches a non-JSON body (e.g. rendered print HTML) through the site-aware client.
  async getText(path: string, params?: Record<string, string | number | undefined>, signal?: AbortSignal): Promise<string> {
    const { json } = await rawApiRequest<string>('GET', path, undefined, { params, signal, text: true })
    return json ?? ''
  },
  // Fetches a binary body (e.g. a rendered PDF) through the site-aware client.
  async getBlob(path: string, params?: Record<string, string | number | undefined>, signal?: AbortSignal): Promise<Blob> {
    const { json } = await rawApiRequest<Blob>('GET', path, undefined, { params, signal, blob: true })
    return json ?? new Blob()
  },
  // Returns the full response envelope including meta.
  getEnvelope<T>(path: string, params?: Record<string, string | number | undefined>) {
    return apiRequestEnvelope<T>('GET', path, undefined, { params })
  },
  // Returns the full response envelope of a POST, including meta. The caller types the data.
  postEnvelope(path: string, body?: unknown, signal?: AbortSignal, headers?: Record<string, string>): Promise<{ data: unknown; meta?: { as_of?: string; time_zone?: string; history?: { state?: string; progress?: number } }; payment_url?: string; expires_at?: string }> {
    return apiRequestEnvelope<unknown>('POST', path, body, { signal, headers })
  },
  post<T>(path: string, body?: unknown, signal?: AbortSignal, headers?: Record<string, string>) {
    return apiRequest<T>('POST', path, body, { signal, headers })
  },
  put<T>(path: string, body?: unknown, signal?: AbortSignal) {
    return apiRequest<T>('PUT', path, body, { signal })
  },
  // Multipart POST for endpoints that reply with a bare JSON object (no data envelope).
  async postForm<T>(path: string, form: FormData, signal?: AbortSignal): Promise<T> {
    const { json } = await rawApiRequest<T>('POST', path, form, { signal })
    return json as T
  },
  delete<T>(path: string, signal?: AbortSignal) {
    return apiRequest<T>('DELETE', path, undefined, { signal })
  },
  forBusinessScope(scope: BusinessScope): ScopedUndakitApi { return createScopedApi(scope) },
}

// Like apiRequest but returns the full envelope.
async function apiRequestEnvelope<T>(
  method: string,
  path: string,
  body?: unknown,
  options: RequestOptions = {},
): Promise<{ data: T; meta?: { total?: number; doctype?: string; config_version?: number; capabilities_version?: string; next_cursor?: string | null; has_more?: boolean; as_of?: string }; payment_url?: string; expires_at?: string }> {
  const { json } = await rawApiRequest<{ data: T; meta?: { total?: number; doctype?: string; config_version?: number; capabilities_version?: string; next_cursor?: string | null; has_more?: boolean; as_of?: string } }>(method, path, body, options)
  if (!json || typeof json !== 'object' || !('data' in json)) throw new TypeError('Malformed Engine response envelope')
  return json
}

async function rawApiRequest<T>(
  method: string,
  path: string,
  body?: unknown,
  options: RequestOptions = {},
): Promise<{ response: Response; json: T | undefined }> {
  const runtime = loadRuntimeConfig()
  const apiBase = runtime.apiBaseUrl.replace(/\/$/, '')
  const requestPath = path.startsWith('/api/') && !getSitePrefix() ? path.slice(4) : sitePath(path)
  const url = new URL((getSitePrefix() ? '' : apiBase) + requestPath, window.location.origin)
  if (options.params) {
    for (const [key, value] of Object.entries(options.params)) {
      if (value !== undefined) {
        url.searchParams.set(key, String(value))
      }
    }
  }

  const isForm = typeof FormData !== 'undefined' && body instanceof FormData
  const headers: Record<string, string> = {
    // Multipart boundaries are set by the browser.
    ...(isForm ? {} : { 'Content-Type': 'application/json' }),
    ...options.headers,
  }
  if (method !== 'GET' && method !== 'HEAD' && method !== 'OPTIONS') {
    const csrf = getCsrfToken()
    if (csrf) headers['X-Undakit-CSRF-Token'] = csrf
  }

  let response: Response
  try {
    response = await fetch(url.toString(), {
      method,
      headers,
      credentials: 'same-origin',
      body: isForm ? (body as FormData) : body ? JSON.stringify(body) : undefined,
      signal: options.signal,
    })
  } catch (error) {
    if (!options.signal?.aborted) recordRequestFailure()
    throw error
  }
  recordRequestSuccess()

  if (!response.ok) {
    if (response.status === 401 && isSessionEndingPath(path)) markSessionEnded()
    throw await toApiError(response)
  }

  if (response.status === 204) {
    return { response, json: undefined }
  }

  if (options.blob) return { response, json: await response.blob() as unknown as T }
  if (options.text) return { response, json: await response.text() as unknown as T }
  const json = await response.json() as T
  noteConfigVersion(json)
  return { response, json }
}

async function toApiError(response: Response): Promise<UndakitApiError> {
  let errorData: ApiErrorResponse
  try {
    errorData = await response.json()
  } catch {
    return new UndakitApiError(getHttpErrorMessage(response.status), 'network_error', response.status)
  }
  const error = errorData.error
  if (typeof error === 'string') {
    return new UndakitApiError(error, 'error', response.status)
  }
  if ('message' in error) {
    const code = getApiErrorCode(error)
    return new UndakitApiError(getApiErrorMessage(error), code, response.status, error.field, error.details)
  }
  if ('errors' in error && error.errors[0]) {
    const first = error.errors[0]
    const code = getApiErrorCode(first)
    return new UndakitApiError(getApiErrorMessage(first), code, response.status, first.field, first.details)
  }
  return new UndakitApiError('Unknown error', 'unknown', response.status)
}
