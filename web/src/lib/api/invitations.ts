import { resolveCloudApiBase } from '@/lib/cloud-api-base'
import { loadRuntimeConfig } from '@/lib/runtime-config'
import { sitePath } from '@/lib/basepath'

export interface InvitationLookup { organization_name: string; tenant_hostname: string; role: string; email: string }
export interface InvitationAccepted { tenant_id: string; hostname: string; handoff_code: string }

export class InvitationError extends Error {
  /** `retryAfter` is the Retry-After header in seconds. `accepted` means the person joined but sign-in could not be prepared. */
  constructor(readonly status: number, readonly code = '', readonly retryAfter?: number, readonly accepted = false, readonly retryable = false) {
    super(`invitation request failed (${status}${code ? ` ${code}` : ''})`)
    this.name = 'InvitationError'
  }
}

/** Reads the one-time token from the address and holds it in memory only. Pure with respect to the page: call it while rendering, and call `scrubInviteToken` from an effect. */
let heldToken = ''
export function readInviteToken(): string {
  if (typeof window === 'undefined') return ''
  const fromUrl = new URL(window.location.href).searchParams.get('token')
  if (fromUrl !== null) heldToken = fromUrl
  return heldToken
}

/** Removes the token from the URL so it is not kept in history or sent in a referrer. History updates notify the router, so this must not run during render. */
export function scrubInviteToken() {
  if (typeof window === 'undefined') return
  const url = new URL(window.location.href)
  if (!url.searchParams.has('token')) return
  url.searchParams.delete('token')
  window.history.replaceState(window.history.state, '', `${url.pathname}${url.search}${url.hash}`)
}

export function forgetInviteToken() { heldToken = '' }

async function cloud<T>(path: string, init: RequestInit = {}): Promise<T> {
  let response: Response
  try {
    response = await fetch(`${resolveCloudApiBase(loadRuntimeConfig().cloudApiBaseUrl)}${path}`, {
      ...init, credentials: 'include', referrerPolicy: 'no-referrer', headers: { 'Content-Type': 'application/json' },
    })
  } catch {
    throw new InvitationError(0, '', undefined, false, true)
  }
  const payload = (await response.json().catch(() => ({}))) as Record<string, unknown>
  if (response.status === 202) return payload as T
  if (!response.ok) {
    const wait = Number(response.headers.get('Retry-After'))
    throw new InvitationError(response.status, typeof payload.code === 'string' ? payload.code : '', wait > 0 ? wait : undefined, payload.accepted === true, payload.retryable === true)
  }
  return payload as T
}

export async function lookupInvitation(token: string): Promise<InvitationLookup> {
  return (await cloud<{ data: InvitationLookup }>(`/api/cloud/invitations/lookup?token=${encodeURIComponent(token)}`)).data
}

const ACCEPT_DELAYS_MS = [1000, 2000, 3000, 5000, 5000, 5000]

/** Accepts the invitation. While the workspace is still granting access (202) the same request is repeated, which resumes it, with growing waits. */
export async function acceptInvitation(token: string, fullName: string, delays = ACCEPT_DELAYS_MS): Promise<InvitationAccepted> {
  for (let attempt = 0; ; attempt++) {
    const result = await cloud<Partial<InvitationAccepted> & { status?: string }>('/api/cloud/invitations/accept', {
      method: 'POST', body: JSON.stringify({ token, full_name: fullName }),
    })
    if (result.status !== 'accepting') return result as InvitationAccepted
    if (attempt >= delays.length) throw new InvitationError(202, 'invitation.accepting', undefined, false, true)
    await new Promise((resolve) => setTimeout(resolve, delays[attempt]))
  }
}

export const signOutOfCloud = () => cloud<unknown>('/api/cloud/auth/signout', { method: 'POST' })

/** Exchanges the one-time Cloud code on the invited tenant, even when the invite page has no /s/:site prefix. */
export const redeemHandoff = async (tenant: string, code: string) => {
  const site = tenant.trim()
  if (!site || site.length > 255) throw new TypeError('The invited workspace could not be identified')
  const response = await fetch(`/s/${encodeURIComponent(site)}/api/auth/cloud/handoff`, {
    method: 'POST', credentials: 'include', referrerPolicy: 'no-referrer',
    headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ code }),
  })
  if (!response.ok) throw new InvitationError(response.status, 'sign_in.failed')
  return response.json()
}

export const goToWorkspace = (tenant?: string) => {
  const site = tenant?.trim()
  window.location.assign(site ? `/s/${encodeURIComponent(site)}/workspace` : sitePath('/workspace'))
}
