import { resolveCloudApiBase } from '@/lib/cloud-api-base'
import { loadRuntimeConfig } from '@/lib/runtime-config'
import { fetchApplicationCatalog } from '@/lib/api/system'
import type { Role } from '@/lib/api/system'

export interface Invitation {
  id: string; email: string; role: string; status: 'pending' | 'accepting' | 'failed' | 'expired'; failure_reason?: string
  send_count: number; last_sent_at?: string; expires_at: string; created_at: string
}

export interface InvitationProblem { code: string; message: string }

/** Flags a Cloud 502/503 body can carry: whether a retry is safe, and whether it needs a fresh Idempotency-Key. */
export interface RetryFlags { retryable?: boolean; new_idempotency_key?: boolean }

export class TeamApiError extends Error {
  /** `retryAfter` is the Retry-After header in seconds, when Cloud sent one. */
  constructor(message: string, readonly status: number, readonly problems: InvitationProblem[] = [], readonly retryAfter?: number, readonly flags: RetryFlags = {}) {
    super(message)
    this.name = 'TeamApiError'
  }
}

/** The Cloud tenant id is the Engine's own tenant identity (the site id), reported as `business_scope.tenant_id` by the application catalog. It is not the `/s/<hostname>` path segment, which differs for provisioned workspaces. */
export async function fetchCloudTenantId(signal?: AbortSignal): Promise<string> {
  const id = (await fetchApplicationCatalog(undefined, signal)).business_scope.tenant_id
  if (!id.trim()) throw new TypeError('The Engine did not report a tenant id')
  return id
}

async function teamFetch<T>(tenant: string, path: string, method: 'GET' | 'POST' | 'DELETE', body?: unknown, headers: Record<string, string> = {}): Promise<{ status: number; data: T }> {
  const base = resolveCloudApiBase(loadRuntimeConfig().cloudApiBaseUrl)
  let response: Response
  try {
    response = await fetch(`${base}/api/cloud/tenants/${encodeURIComponent(tenant)}${path}`, {
      method, credentials: 'include', headers: { 'Content-Type': 'application/json', ...headers }, body: body === undefined ? undefined : JSON.stringify(body),
    })
  } catch {
    throw new TeamApiError('Undakit Cloud could not be reached.', 0)
  }
  if (!response.ok) {
    let payload: { error?: unknown; problems?: unknown } & RetryFlags = {}
    try { payload = await response.json() } catch { /* plain-text or empty body */ }
    const retryAfter = Number(response.headers.get('Retry-After'))
    throw new TeamApiError(
      typeof payload.error === 'string' ? payload.error : '', response.status,
      Array.isArray(payload.problems) ? (payload.problems as InvitationProblem[]) : [], retryAfter > 0 ? retryAfter : undefined,
      { retryable: payload.retryable === true, new_idempotency_key: payload.new_idempotency_key === true },
    )
  }
  return { status: response.status, data: ((await response.json()) as { data: T }).data }
}
const teamRequest = async <T>(tenant: string, suffix: string, method: 'GET' | 'POST', body?: unknown) => (await teamFetch<T>(tenant, `/invitations${suffix}`, method, body)).data

export const listInvitations = (tenant: string) => teamRequest<Invitation[]>(tenant, '', 'GET')
export const createInvitation = (tenant: string, input: { email: string; role: string }) => teamRequest<Invitation>(tenant, '', 'POST', input)
export const resendInvitation = (tenant: string, id: string) => teamRequest<Invitation>(tenant, `/${encodeURIComponent(id)}/resend`, 'POST')
export const revokeInvitation = (tenant: string, id: string) => teamRequest<{ id: string; status: 'revoked' }>(tenant, `/${encodeURIComponent(id)}/revoke`, 'POST')

/** Roles an owner may hand out, alphabetical. Role data has no assignable flag, so owner/admin roles are never offered. */
export function assignableRoles(roles: Role[] | undefined): Role[] {
  return (roles ?? [])
    .filter((role) => !['administrator', 'owner', 'admin'].includes(role.name.trim().toLowerCase()))
    .sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: 'base' }))
}

const formatWait = (s: number) => (s >= 3600 ? `${Math.ceil(s / 3600)} h` : s >= 60 ? `${Math.ceil(s / 60)} min` : `${Math.ceil(s)} s`)
const PROBLEM_COPY: Record<string, string> = {
  'member.already_exists': 'This person is already a member of this workspace.',
  'member.email_in_use': 'This email already belongs to an existing user in this workspace. An administrator needs to resolve it before inviting.',
  'role.unknown': 'That role no longer exists. Pick another role.',
  'role.not_assignable': 'That role cannot be given by invitation. Pick another role.',
}
const STATUS_COPY: Record<number, string> = {
  0: 'Undakit Cloud could not be reached from this address. Check your connection and try again. If this keeps happening, sign in at Undakit Cloud first.',
  400: 'Enter a valid email address and choose a role.',
  401: 'Your Undakit Cloud session has expired. Sign in again to invite team members.',
  403: 'Only owners and admins can invite team members.',
  404: 'This workspace was not found in your Undakit Cloud organization.',
  409: 'This invitation is being accepted or has already changed. Refresh the list and try again.',
  502: 'The invitation could not be completed or its email could not be sent. Try again; an invitation that was saved shows below with Resend.',
  503: 'Invitations are not available for this workspace yet. Ask your administrator to update the workspace or Studio address.',
}

/** Plain-language copy for every status the Cloud route documents. `retryIn` is the live 429 countdown in seconds. */
export function teamErrorMessage(error: unknown, retryIn?: number): string {
  if (!(error instanceof TeamApiError)) return error instanceof Error && error.message ? error.message : 'Something went wrong. Try again.'
  if (error.status === 429) {
    const wait = retryIn ?? error.retryAfter
    return wait === 0 ? 'You can try again now.' : `Invitation limit reached. Try again in ${wait ? formatWait(wait) : 'a while'}.`
  }
  const known = error.problems.map((problem) => PROBLEM_COPY[problem.code]).find(Boolean)
  if (known && (error.status === 409 || error.status === 422)) return known
  if (error.status === 422) return error.problems.map((problem) => problem.message).filter(Boolean).join(' ') || 'That role cannot be used for an invitation.'
  return STATUS_COPY[error.status] || error.message || 'Something went wrong. Try again.'
}

/** Automatic follow-ups while Cloud answers 202 (revoke not finished): `attempts` extra DELETEs, `delayMs` apart. Mutable so tests can shorten it. */
export const removeRetry = { attempts: 3, delayMs: 2000 }

/** Removes a member from the team. Resolves 'removed', or 'pending' when Cloud still answers 202 after the bounded retries (retry with the same key). */
export async function removeMember(tenant: string, subject: string, idempotencyKey: string, onRetry?: (attempt: number) => void): Promise<'removed' | 'pending'> {
  const path = `/members/${encodeURIComponent(subject)}`
  for (let attempt = 0; attempt <= removeRetry.attempts; attempt++) {
    if (attempt > 0) {
      onRetry?.(attempt)
      await new Promise((resolve) => setTimeout(resolve, removeRetry.delayMs))
    }
    if ((await teamFetch(tenant, path, 'DELETE', undefined, { 'Idempotency-Key': idempotencyKey })).status === 200) return 'removed'
  }
  return 'pending'
}

const ENGINE_REFUSALS: Record<string, string> = {
  'user.self_disable': 'You cannot disable your own account.',
  'user.self_demote': 'You cannot change your own role.',
  'user.last_administrator': 'This would leave the workspace without an enabled Administrator.',
}
const REMOVE_COPY: Record<number, string> = {
  0: STATUS_COPY[0],
  401: 'Your Undakit Cloud session has expired. Sign in again to remove team members.',
  403: 'Only owners and admins can remove team members.',
  404: 'This person is not a member of this organisation. They may already have been removed.',
  409: 'This person cannot be removed: you cannot remove yourself, the owner, or the last Administrator.',
  502: 'The workspace could not complete the removal. Nothing was changed. Try again.',
  503: 'Access was already revoked, but the team list could not be updated. Try again to finish.',
}

/** Copy for a refused role change, disable/enable or removal. Engine 409s name their guard in `details.field`. */
export function memberErrorMessage(error: unknown): string {
  if (error instanceof TeamApiError) {
    if (error.status === 409 && error.message) return error.message
    if (error.status === 502 && !error.flags.retryable) return 'The removal needs operator recovery before it can continue. Nothing was changed. Contact support.'
    return REMOVE_COPY[error.status] || error.message || 'Something went wrong. Try again.'
  }
  const field = (error as { details?: { field?: unknown } } | null)?.details?.field
  const refusal = typeof field === 'string' ? ENGINE_REFUSALS[field] : undefined
  return refusal || (error instanceof Error && error.message ? error.message : 'Something went wrong. Try again.')
}
