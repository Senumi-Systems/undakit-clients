import { api } from './client'
import { recordsWritten } from '@/lib/record-writes'
import { queryClient } from '@/lib/query-client'
import { doctypeSchemaQuery } from './doctype-schema'
import type { ListParams, ListResponse } from '@/types/api'
import type { Document } from '@/types/undakit'
import { isOwnerControlledDocType } from '@/components/views/owned-module-policy'

// The schema comes from the shared cache, so a list read costs one request, not two.
async function assertGenericResourceAccess(doctype: string): Promise<void> {
  const schema = await queryClient.fetchQuery(doctypeSchemaQuery(doctype))
  if (isOwnerControlledDocType(schema.doctype)) {
    throw new Error(`${doctype} is owner controlled and cannot be accessed through generic resource APIs.`)
  }
}

export async function fetchList(
  doctype: string,
  params: ListParams = {},
): Promise<ListResponse<Document>> {
  await assertGenericResourceAccess(doctype)
  const queryParams: Record<string, string | number | undefined> = {
    limit: params.limit ?? 50,
    offset: params.offset ?? 0,
  }
  if (params.order_by) queryParams.order_by = params.order_by
  if (params.filters) queryParams.filters = params.filters
  if (params.fields) queryParams.fields = JSON.stringify(params.fields)
  if (params.search) queryParams.search = params.search

  // Use getEnvelope to preserve meta (total, doctype).
  const result = await api.getEnvelope<Document[]>(
    `/api/v1/resource/${encodeURIComponent(doctype)}`,
    queryParams,
  )
  return {
    data: result.data ?? [],
    meta: {
      doctype: result.meta?.doctype || doctype,
      total: result.meta?.total ?? 0,
    },
  }
}

export async function fetchDocument(doctype: string, name: string): Promise<Document> {
  await assertGenericResourceAccess(doctype)
  return api.get<Document>(
    `/api/v1/resource/${encodeURIComponent(doctype)}/${encodeURIComponent(name)}`,
  )
}

export interface RecordHistoryEntry {
  actor: string
  action: 'created' | 'updated' | 'deleted' | 'emailed' | 'email_failed' | 'approval_requested' | 'approved' | 'rejected' | 'returned_for_changes'
  created_at: string
  summary?: string
  recipient?: string
  comment?: string
  changes: Array<{ field_label: string; field_type: string; before: unknown; after: unknown }>
}

export async function emailRecord(doctype: string, name: string, recipient: string): Promise<void> {
  await assertGenericResourceAccess(doctype)
  await api.post<{ sent: boolean; recipient: string }>(`/api/v1/resource/${encodeURIComponent(doctype)}/${encodeURIComponent(name)}/email`, { recipient })
}

export interface ExportRequest {
  recipient: string
  format?: 'csv' | 'pdf'
  fields?: string[]
  filters?: string
  search?: string
  order_by?: string
  names?: string[]
}
export interface ExportJob {
  id: string
  status: 'queued' | 'sending' | 'sent' | 'outcome_unknown' | string
  recipient: string
  error_code?: string
  created_at: string
  updated_at: string
}
export async function createRecordExport(doctype: string, request: ExportRequest, name?: string): Promise<ExportJob> {
  await assertGenericResourceAccess(doctype)
  const path = name
    ? `/api/v1/resource/${encodeURIComponent(doctype)}/${encodeURIComponent(name)}/export`
    : `/api/v1/resource/${encodeURIComponent(doctype)}/export`
  return api.post<ExportJob>(path, request)
}
export async function fetchRecordExport(doctype: string, id: string): Promise<ExportJob> {
  await assertGenericResourceAccess(doctype)
  return api.get<ExportJob>(`/api/v1/resource/${encodeURIComponent(doctype)}/export/${encodeURIComponent(id)}`)
}

export async function fetchRecordHistory(doctype: string, name: string): Promise<RecordHistoryEntry[]> {
  await assertGenericResourceAccess(doctype)
  return api.get<RecordHistoryEntry[]>(
    `/api/v1/resource/${encodeURIComponent(doctype)}/${encodeURIComponent(name)}/history`,
    { limit: 20 },
  )
}

// fetchPublicList fetches data through the public (unauthenticated) resource API.
// The server enforces field whitelisting and server-owned filters.
export async function fetchPublicList(
  doctype: string,
  params: ListParams = {},
): Promise<ListResponse<Document>> {
  const queryParams: Record<string, string | number | undefined> = {
    limit: params.limit ?? 50,
    offset: params.offset ?? 0,
  }
  if (params.order_by) queryParams.order_by = params.order_by
  if (params.filters) queryParams.filters = params.filters
  if (params.fields) queryParams.fields = JSON.stringify(params.fields)
  if (params.search) queryParams.search = params.search

  const result = await api.getEnvelope<Document[]>(
    `/api/v1/public/resource/${encodeURIComponent(doctype)}`,
    queryParams,
  )
  return {
    data: result.data ?? [],
    meta: {
      doctype: result.meta?.doctype || doctype,
      total: result.meta?.total ?? 0,
    },
  }
}

export async function createDocument(doctype: string, data: Record<string, unknown>): Promise<Document> {
  await assertGenericResourceAccess(doctype)
  const created = await api.post<Document>(`/api/v1/resource/${encodeURIComponent(doctype)}`, data)
  recordsWritten()
  return created
}

export async function updateDocument(
  doctype: string,
  name: string,
  data: Record<string, unknown>,
): Promise<Document> {
  await assertGenericResourceAccess(doctype)
  // Resource reads include server-owned columns for display and optimistic
  // concurrency. They are not writable DocType fields, so keep them out of
  // the mutation body (the record name is already in the URL).
  const systemFields = new Set([
    'name', 'owner', 'creation', 'modified', 'modified_by', 'doc_status',
    'idx', 'parent', 'parentfield', 'parenttype',
  ])
  const payload = Object.fromEntries(Object.entries(data).filter(([key]) => key !== '_version' && !systemFields.has(key)))
  const expectedVersion = typeof data._version === 'string' ? data._version : ''
  if (expectedVersion) payload._version = expectedVersion
  const updated = await api.put<Document>(
    `/api/v1/resource/${encodeURIComponent(doctype)}/${encodeURIComponent(name)}`,
    payload,
  )
  recordsWritten()
  return updated
}

export async function deleteDocument(doctype: string, name: string): Promise<void> {
  await assertGenericResourceAccess(doctype)
  await api.delete(`/api/v1/resource/${encodeURIComponent(doctype)}/${encodeURIComponent(name)}`)
  recordsWritten()
}

