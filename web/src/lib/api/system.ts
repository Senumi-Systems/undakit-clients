import { api } from './client'
import { normalizeTenantExperience } from '@/lib/tenant-experience-normalize'
import { getSitePrefix } from '../basepath'
import type { NavigationConfig, TenantExperience } from '@/types/api'
import { decodeContract } from '@/generated/engine-v2'
import type { ApplicationCatalog, BusinessScope, ConfigurationDraftResultV2 } from '@/generated/engine-v2'
import { loadRuntimeConfig } from '../runtime-config'
import type { DocTypeSchema, DocType, ReferenceInfo } from '@/types/undakit'

export async function fetchNavigation(): Promise<NavigationConfig> {
	const navigation = await api.get<NavigationConfig>('/api/v1/system/navigation')
	// Older and empty tenant configs may serialize a nil Go slice as null.
	return { ...navigation, modules: Array.isArray(navigation.modules) ? navigation.modules : [] }
}

export function navigationQueryKey(): readonly ['navigation', string] {
  const route = typeof window === 'undefined' ? '' : getSitePrefix() || window.location.host
  return ['navigation', `${loadRuntimeConfig().apiBaseUrl}|${route}`]
}

/** Shared cache entry for the tenant's permission-filtered DocType list. */
export function doctypesQueryKey(): readonly ['doctypes'] {
  return ['doctypes']
}

export async function fetchApplicationCatalog(scope?: BusinessScope, signal?: AbortSignal): Promise<ApplicationCatalog> {
  const raw = scope
    ? await api.forBusinessScope(scope).getApplicationCatalog(signal)
    : await api.get<unknown>('/api/v2/modules/catalog', undefined, signal)
  return decodeContract<ApplicationCatalog>('ApplicationCatalog', raw)
}

export function applicationCatalogQueryKey(scope: BusinessScope, actor: string): readonly (string | number)[] {
  const route = typeof window === 'undefined' ? '' : getSitePrefix() || window.location.host
  return [
    'application-catalog', `${loadRuntimeConfig().apiBaseUrl}|${route}`, actor,
    scope.tenant_id, scope.kind, scope.kind === 'legal_entity' ? scope.legal_entity_id : '',
  ]
}

export async function fetchTenantExperience(): Promise<TenantExperience> {
  return normalizeTenantExperience(await api.get<unknown>('/api/v1/system/branding'))
}

export interface AuditEntry {
  id: string
  operation_id: string
  correlation_id?: string
  causation_id?: string
  source?: string
  principal_type?: string
  principal_id?: string
  actor_user?: string
  command: string
  doctype?: string
  doc_name?: string
  status: string
  error_code?: string
  payload_hash?: string
  before_hash?: string
  after_hash?: string
  created_at: string
}

export async function fetchAudit(params?: { doctype?: string; doc_name?: string; limit?: number }): Promise<AuditEntry[]> {
  return api.get<AuditEntry[]>('/api/v1/system/audit', params)
}

export interface AgentPermission { doctype: string; operation: string; if_owner?: boolean; scope?: string }
export interface AgentManifest {
  id: string
  name: string
  roles?: string[]
  direct_permissions?: AgentPermission[]
  denied_permissions?: AgentPermission[]
  approval_rules?: AgentPermission[]
  /** Legacy fields retained for read compatibility during migration. */
  granted_capabilities?: string[]
  prohibited_actions?: string[]
  approval_gates?: string[]
  updated_at?: string
}
export interface AgentRun { id: string; agent_id: string; status: string; doctype?: string; operation?: string; capability?: string; approval_required: boolean; handoff_task?: string; created_at: string }
export function fetchAgentManifest(id: string) { return api.get<AgentManifest>(`/api/v1/system/agents/${encodeURIComponent(id)}`) }
export function saveAgentManifest(id: string, manifest: Omit<AgentManifest, 'id'>) { return api.put<AgentManifest>(`/api/v1/system/agents/${encodeURIComponent(id)}`, manifest) }
export function fetchAgentRuns(id: string) { return api.get<AgentRun[]>(`/api/v1/system/agents/${encodeURIComponent(id)}/runs`) }
export interface PermissionCatalogItem { doctype: string; operation: string; label: string }
export interface EffectiveAgentPermission { doctype: string; operation: string; allowed: boolean; source: string; approval_required: boolean }
export function fetchPermissionCatalog() { return api.get<PermissionCatalogItem[]>('/api/v1/system/permissions/catalog') }
export function fetchAgentEffectivePermissions(id: string) { return api.get<EffectiveAgentPermission[]>(`/api/v1/system/agents/${encodeURIComponent(id)}/effective-permissions`) }

export async function updateTenantExperience(experience: TenantExperience): Promise<TenantExperience> {
  return api.put<TenantExperience>('/api/v1/system/experience', experience)
}

// A record type with no fields or no constraints can arrive with those lists as null (a nil Go
// slice), while every page reads them as arrays. Fixing it where the record type enters keeps one
// such type from breaking a page that works for all the others.
export function withLists<T extends DocType>(doctype: T): T {
  // Only a null is replaced: a list the Engine left out stays left out.
  return { ...doctype, fields: doctype.fields ?? [], ...(doctype.doc_constraints === null ? { doc_constraints: [] } : {}) }
}

export async function fetchDoctypeSchema(
  doctype: string,
  state?: string,
): Promise<DocTypeSchema> {
  const params: Record<string, string | undefined> = {}
  if (state) params.state = state
  const schema = await api.get<DocTypeSchema>(`/api/v1/system/doctype/${encodeURIComponent(doctype)}`, params)
  return schema?.doctype ? { ...schema, doctype: withLists(schema.doctype) } : schema
}

// --- Admin: Doctypes ---

export async function fetchDoctypes(): Promise<DocType[]> {
	const doctypes = await api.get<DocType[] | null>('/api/v1/system/doctypes')
	// Empty tenant registries can serialize a nil Go slice as null.
	return Array.isArray(doctypes) ? doctypes.map(withLists) : []
}

export async function createDoctype(
  data: DocType,
  activate = false,
): Promise<{ doctype: DocType; version_id: string; version_num: number; status: string }> {
  const path = activate ? '/api/v1/system/doctype' : '/api/v1/system/doctype?activate=false'
  return api.post(path, data)
}

export async function saveDoctypeAndScreensDraft(
  doctype: DocType,
  views: Array<Record<string, unknown>>,
  proposalId = `studio-doctype-${crypto.randomUUID()}`,
  relatedDoctypes: DocType[] = [],
): Promise<ConfigurationDraftResultV2> {
  if (!proposalId.trim()) throw new TypeError('A configuration proposal id is required')
  const result = await api.post<unknown>('/api/v1/system/config/drafts', {
    proposal_id: proposalId,
    doctypes: [doctype, ...relatedDoctypes],
    views,
  })
  return decodeContract<ConfigurationDraftResultV2>('ConfigurationDraftResultV2', result)
}

export async function saveUpdatedDoctypeDraft(
  doctype: DocType,
  draftConfigVersionId?: string,
  baseConfigVersionId?: string,
): Promise<ConfigurationDraftResultV2> {
  const result = await api.post<unknown>('/api/v1/system/config/drafts', {
    proposal_id: `studio-doctype-edit-${crypto.randomUUID()}`,
    ...(draftConfigVersionId ? { draft_config_version_id: draftConfigVersionId } : {}),
    ...(baseConfigVersionId ? { base_config_version_id: baseConfigVersionId } : {}),
    doctypes: [],
    updated_doctypes: [doctype],
  })
  return decodeContract<ConfigurationDraftResultV2>('ConfigurationDraftResultV2', result)
}

export async function updateDoctype(
  name: string,
  data: DocType,
  activate = false,
): Promise<{ doctype: DocType; version_id: string; version_num: number; status: string }> {
  const path = activate
    ? `/api/v1/system/doctype/${encodeURIComponent(name)}`
    : `/api/v1/system/doctype/${encodeURIComponent(name)}?activate=false`
  return api.put(path, data)
}

export async function deleteDoctype(name: string): Promise<{ message: string }> {
  return api.delete(`/api/v1/system/doctype/${encodeURIComponent(name)}`)
}

export async function validateDoctype(data: DocType): Promise<DocType> {
  return api.post<DocType>('/api/v1/system/doctype/validate', data)
}

export async function fetchDoctypeYaml(name: string): Promise<string> {
  const url = new URL(`/api/v1/system/doctype/${encodeURIComponent(name)}?format=yaml`, window.location.origin)
  const response = await fetch(url.toString(), { credentials: 'same-origin' })
  if (!response.ok) throw new Error('Failed to fetch YAML')
  return response.text()
}

export async function fetchDoctypeReferences(name: string): Promise<ReferenceInfo[]> {
  return api.get<ReferenceInfo[]>(`/api/v1/system/doctype/${encodeURIComponent(name)}/references`)
}

// --- Admin: Dry-Run ---

export interface TieredChange {
  tier: 'safe' | 'warning' | 'blocked'
  doctype: string
  field?: string
  change: string
  rows: number
  ddl?: string
  message: string
}

export interface ActivationPreview {
  ddl: string[]
  changes: TieredChange[]
  blocked: TieredChange[]
  warnings: TieredChange[]
}

export async function dryRunDoctype(data: DocType): Promise<ActivationPreview> {
  return api.post<ActivationPreview>('/api/v1/system/doctype/dry-run', data)
}

// --- Admin: Config Versions ---

export interface ConfigVersion {
  id: string
  site: string
  version: number
  created_at: string
  created_by: string
  label: string
  status: 'Draft' | 'Active' | 'Superseded'
}

export function isImmutableConfigVersion(version: Pick<ConfigVersion, 'status'>): boolean {
  return version.status !== 'Draft'
}

export function selectRollbackTargetVersion(versions: ConfigVersion[]): ConfigVersion | null {
  const immutable = versions.filter(isImmutableConfigVersion)
  return immutable.sort((a, b) => b.version - a.version)[0] ?? null
}

export interface ConfigVersionPreview {
  version_id: string
  status: string
  doctypes_in_snapshot: number
  roles_in_snapshot: number
  permissions_in_snapshot: number
  diff_summary: string
  is_breaking: boolean
  newer_active_versions: number
  changes?: Array<{
    type?: string
    doctype?: string
    field?: string
    old_value?: string
    new_value?: string
    message?: string
    breaking?: boolean
  }>
  section_changes?: Array<{
    section: string
    change: 'added' | 'removed' | 'modified'
    name: string
    details: string
  }>
  change_list_version: string
  warning?: string
}

export interface RollbackVersionPreview {
  version_id: string
  status: string
  doctypes_in_snapshot: number
  diff_summary: string
  is_breaking: boolean
  would_remove_doctypes: string[]
  changes: number
  warning?: string
}

export async function fetchConfigVersionPreview(id: string): Promise<ConfigVersionPreview> {
  return api.get(`/api/v1/system/config/versions/${id}/preview`)
}

export async function fetchConfigHeadSnapshot(): Promise<VersionSnapshot> {
  return api.get('/api/system/config/versions/head/snapshot')
}

export async function fetchRollbackVersionPreview(id: string): Promise<RollbackVersionPreview> {
  return api.get(`/api/v1/system/config/versions/${id}/rollback-preview`)
}

export async function activateVersion(id: string): Promise<{ message: string; status: string }> {
  return api.post(`/api/v1/system/config/versions/${id}/activate`)
}

export async function discardVersion(id: string): Promise<{ message: string; status: string }> {
  return api.post(`/api/v1/system/config/versions/${id}/discard`)
}

const rollbackIdempotencyKeys = new Map<string, string>()

function rollbackKeyStorageKey(id: string): string {
  const scope = typeof window === 'undefined' ? '' : getSitePrefix() || window.location.host
  return `undakit.config-rollback-key.v1.${scope}.${id}`
}

function rollbackIdempotencyKey(id: string, requestedKey?: string): string {
  if (requestedKey) return requestedKey
  const key = rollbackKeyStorageKey(id)
  const cached = rollbackIdempotencyKeys.get(key)
  if (cached) return cached
  let stored = ''
  try { stored = window.sessionStorage.getItem(key) || '' } catch { /* Keep the retry key in memory for this tab. */ }
  const value = stored || crypto.randomUUID()
  rollbackIdempotencyKeys.set(key, value)
  try { window.sessionStorage.setItem(key, value) } catch { /* Server retries still use the in-memory key. */ }
  return value
}

function clearRollbackIdempotencyKey(id: string): void {
  const storageKey = rollbackKeyStorageKey(id)
  rollbackIdempotencyKeys.delete(storageKey)
  try { window.sessionStorage.removeItem(storageKey) } catch { /* The completed operation is safe to retry. */ }
}

export async function rollbackVersion(id: string, requestedKey?: string): Promise<{ message: string; status: string; operation_id?: string }> {
  const key = rollbackIdempotencyKey(id, requestedKey)
  // A failed request keeps its key so a retry is recognised as the same rollback.
  const result = await api.post<{ message: string; status: string; operation_id?: string }>(
    `/api/v1/system/config/versions/${id}/rollback`, undefined, undefined, { 'Idempotency-Key': key },
  )
  clearRollbackIdempotencyKey(id)
  return result
}

export interface VersionSnapshot {
  version_id: string
  version: number
  site: string
  label: string
  status?: string
  doctype_names: string[]
  doctype_count: number
  roles_count: number
  permissions_count: number
  snapshot: Record<string, unknown>
  pack_files: Array<{ path: string; content: string; content_type: string }>
}

export async function fetchVersionSnapshot(id: string): Promise<VersionSnapshot> {
  return api.get(`/api/v1/system/config/versions/${id}/snapshot`)
}

// --- Admin: Import (FormData upload) ---

export async function importDoctypeYaml(file: File): Promise<DocType> {
  const formData = new FormData()
  formData.append('file', file)
  // Use fetch directly since the api client always sends JSON.
  const url = new URL('/api/v1/system/config/import', window.location.origin)
  const csrfMatch = document.cookie.match(/(?:^|;\s*)undakit_csrf=([^;]*)/)
  const csrf = csrfMatch ? decodeURIComponent(csrfMatch[1]) : ''
  const response = await fetch(url.toString(), {
    method: 'POST',
    credentials: 'same-origin',
    headers: csrf ? { 'X-Undakit-CSRF-Token': csrf } : {},
    body: formData,
  })
  if (!response.ok) {
    const err = await response.json().catch(() => ({ error: 'Upload failed' }))
    throw new Error(typeof err.error === 'string' ? err.error : err.error?.message || 'Upload failed')
  }
  const json = await response.json()
  return json.data
}

// --- Admin: Roles ---

export interface Role {
  name: string
  workspace_access: boolean
  description: string
}

export interface ConfigurationMutationDraftResult {
  version_id: string
  version_num: number
  status: string
}

export async function fetchRoles(): Promise<Role[]> {
  return api.get<Role[]>('/api/v1/system/roles')
}

// Roles are identified by exact name, so a repeated name is the same role.
export function uniqueRoleNames(roles: readonly Pick<Role, 'name'>[] | undefined): string[] {
  return [...new Set((roles ?? []).map((role) => role.name).filter(Boolean))]
}

export async function createRole(data: Role): Promise<ConfigurationMutationDraftResult> {
  return api.post<ConfigurationMutationDraftResult>('/api/v1/system/roles?activate=false', data)
}

export async function updateRole(name: string, data: Role): Promise<Role> {
  return api.put<Role>(`/api/v1/system/roles/${encodeURIComponent(name)}`, data)
}

export async function deleteRole(name: string): Promise<ConfigurationMutationDraftResult> {
  return api.delete(`/api/v1/system/roles/${encodeURIComponent(name)}?activate=false`)
}

// --- Admin: Permissions ---

export interface Permission {
  doctype: string
  role: string
  read: boolean
  write: boolean
  create: boolean
  delete: boolean
  submit: boolean
  cancel: boolean
  amend: boolean
  export: boolean
  import: boolean
  report: boolean
  if_owner: boolean
}

export async function fetchPermissions(): Promise<Permission[]> {
  return api.get<Permission[]>('/api/v1/system/permissions')
}

export async function savePermissions(permissions: Permission[], expectedConfigVersionID?: string): Promise<ConfigurationMutationDraftResult> {
  const params = new URLSearchParams({ 'activate': 'false' })
  if (expectedConfigVersionID) params.set('expected_config_version_id', expectedConfigVersionID)
  return api.put<ConfigurationMutationDraftResult>(`/api/v1/system/permissions?${params.toString()}`, permissions)
}

export interface SystemGraphNode {
  id: string
  kind: 'doctype' | 'workflow' | 'field'
  label: string
  detail: string
  doctype?: string
}

export interface SystemGraphEdge {
  from: string
  to: string
  relation: string
  via?: string
}

export interface SystemGraphResponse {
  nodes: SystemGraphNode[]
  edges: SystemGraphEdge[]
}

export async function fetchSystemGraph(): Promise<SystemGraphResponse> {
  return api.get<SystemGraphResponse>('/api/v1/system/graph')
}

// --- Admin: Users ---

export interface User {
  name: string
  email: string
  full_name: string
  roles: string[]
  enabled: boolean
  created: string
  modified: string
}

export interface UserDirectoryEntry {
  name: string
  email: string
  full_name: string
}

export async function fetchUserDirectory(params?: { search?: string; limit?: number }): Promise<UserDirectoryEntry[]> {
  return api.get<UserDirectoryEntry[]>('/api/v1/system/user-directory', {
    q: params?.search,
    limit: params?.limit,
  })
}

export async function fetchUserDirectoryByNames(names: string[]): Promise<UserDirectoryEntry[]> {
  if (names.length === 0) return []
  return api.get<UserDirectoryEntry[]>('/api/v1/system/user-directory', { names: names.join(',') })
}

export interface UserUpdateRequest {
  roles?: string[]
  enabled?: boolean
}

export async function fetchUsers(): Promise<User[]> {
  return api.get<User[]>('/api/v1/system/users')
}

export async function fetchUser(name: string): Promise<User> {
  return api.get<User>(`/api/v1/system/users/${encodeURIComponent(name)}`)
}

export async function updateUser(name: string, data: UserUpdateRequest): Promise<User> {
  return api.put<User>(`/api/v1/system/users/${encodeURIComponent(name)}`, data)
}

// --- Admin: Secrets ---

export interface SecretEntry {
  key_name: string
  updated_at: string
}

export interface SecretSetRequest {
  key: string
  value: string
}

export async function fetchSecrets(): Promise<SecretEntry[]> {
  return api.get<SecretEntry[]>('/api/v1/system/secrets')
}

export interface EmailProviderStatus { configured: boolean }

export function fetchEmailProviderStatus(): Promise<EmailProviderStatus> {
  return api.get<EmailProviderStatus>('/api/v1/system/email/provider')
}

export function sendEmailProviderTest(): Promise<{ sent: boolean }> {
  return api.post<{ sent: boolean }>('/api/v1/system/email/test')
}

export async function setSecret(data: SecretSetRequest): Promise<{ message: string; key: string }> {
  return api.post('/api/v1/system/secrets', data)
}

export async function deleteSecret(key: string): Promise<{ message: string; key: string }> {
  return api.delete(`/api/v1/system/secrets/${encodeURIComponent(key)}`)
}
