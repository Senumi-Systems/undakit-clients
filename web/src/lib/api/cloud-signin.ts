import { resolveCloudApiBase } from '@/lib/cloud-api-base'
import { loadRuntimeConfig } from '@/lib/runtime-config'

/** A failed Assistant sign-in. `message` is plain text that is safe to show; the response body is never kept. */
export class AssistantSignInError extends Error {
  constructor(readonly status: number, message: string) {
    super(message)
    this.name = 'AssistantSignInError'
  }
}

export interface AssistantSession {
  /** The Engine site the handoff code belongs to: tenant id, or hostname when Cloud sends no id. */
  tenant: string
  handoffCode: string
}

const CONNECTION_FAILED = 'Failed to fetch'
const FALLBACK = 'We couldn’t sign you in. Try again in a moment.'

function csrfToken(): string {
  const match = document.cookie.match(/(?:^|;\s*)undakit_csrf=([^;]*)/)
  return match ? decodeURIComponent(match[1]) : ''
}

function signInMessage(status: number, body: Record<string, unknown>): string {
  if (status === 401) return 'That email and password don’t match a Assistant account.'
  if (status === 202) return 'Your workspace is still being set up. Try again in a minute.'
  return typeof body.error === 'string' && body.error ? body.error : FALLBACK
}

function firstString(...values: unknown[]): string {
  return values.find((value): value is string => typeof value === 'string' && value !== '') ?? ''
}

/**
 * Signs in with a Assistant (Undakit Cloud) account. Cloud answers 200 with a one-time
 * handoff code for the account's default workspace; 202 means that workspace is
 * still being set up. Cloud picks the workspace, so this form cannot choose one.
 */
export async function signInWithAssistant(email: string, password: string): Promise<AssistantSession> {
  const base = resolveCloudApiBase(loadRuntimeConfig().cloudApiBaseUrl)
  let response: Response
  try {
    response = await fetch(`${base}/api/cloud/auth/signin`, {
      method: 'POST', credentials: 'include', referrerPolicy: 'no-referrer',
      headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email, password }),
    })
  } catch {
    throw new AssistantSignInError(0, CONNECTION_FAILED)
  }
  const body = (await response.json().catch(() => ({}))) as Record<string, unknown>
  const tenant = firstString(body.tenant_id, body.hostname)
  if (response.status !== 200 || !tenant || typeof body.handoff_code !== 'string') {
    throw new AssistantSignInError(response.status, signInMessage(response.status, body))
  }
  return { tenant, handoffCode: body.handoff_code }
}

/** Exchanges the one-time code on the tenant's Engine, which sets the workspace session cookie. */
export async function redeemTenantHandoff(tenant: string, code: string): Promise<void> {
  let response: Response
  try {
    const token = csrfToken()
    response = await fetch(`/s/${encodeURIComponent(tenant)}/api/auth/cloud/handoff`, {
      method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json', ...(token ? { 'X-Undakit-CSRF-Token': token } : {}) }, body: JSON.stringify({ code }),
    })
  } catch {
    throw new AssistantSignInError(0, CONNECTION_FAILED)
  }
  if (!response.ok) throw new AssistantSignInError(response.status, 'Your workspace couldn’t be opened. Sign in again.')
}

/** Opens the workspace home (or the return path) on the tenant's site prefix. */
export function openTenantWorkspace(tenant: string, returnTo: string): void {
  window.location.assign(`/s/${encodeURIComponent(tenant)}${returnTo}`)
}
