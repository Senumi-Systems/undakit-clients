import { useCallback, useEffect, useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { TeamApiError, listInvitations } from '@/lib/api/team'
import { useCloudTenantId } from '@/lib/use-cloud-tenant'

/** Counts down a 429 Retry-After. `arm(error)` starts it from an event handler; `remaining` is null when none applies. */
export function useRetryCountdown() {
  const [wait, setWait] = useState({ until: 0, now: 0 })
  const { until, now } = wait
  useEffect(() => {
    if (!until) return
    const timer = setInterval(() => setWait({ until, now: Date.now() }), 1000)
    return () => clearInterval(timer)
  }, [until])
  const arm = useCallback((error: unknown) => {
    const seconds = error instanceof TeamApiError && error.status === 429 ? error.retryAfter ?? 0 : 0
    const start = Date.now()
    setWait({ until: seconds ? start + seconds * 1000 : 0, now: start })
  }, [])
  return { remaining: until ? Math.max(0, Math.ceil((until - now) / 1000)) : null, arm }
}

/** The Assistant password field in the Cloud sign-in panel (one per page). */
export const CLOUD_PASSWORD_ID = 'team-cloud-password'

/** Cloud answers 401 when this browser has no Cloud session (the workspace session is separate). */
export const isCloudSessionError = (error: unknown) => error instanceof TeamApiError && error.status === 401

/** Invitation state for the Team page. One hook feeds the notices above the list, the rows inside it and the invite dialog. */
export function useTeamInvitations() {
  const queryClient = useQueryClient()
  const { tenant, isLoading: tenantLoading, error: tenantError, retry: retryTenant } = useCloudTenantId()
  const [inviteOpen, setInviteOpen] = useState(false)
  const [notice, setNotice] = useState('')
  const [busyId, setBusyId] = useState('')
  const [actionError, setActionError] = useState<unknown>(null)
  const [cloudSignInRequested, setCloudSignInRequested] = useState(false)
  const countdown = useRetryCountdown()
  const queryKey = ['team', 'invitations', tenant]
  const { data, isLoading, error, refetch } = useQuery({ queryKey, queryFn: () => listInvitations(tenant!), enabled: Boolean(tenant), retry: false })
  const cloudSignInNeeded = cloudSignInRequested || isCloudSessionError(error)
  const run = async (id: string, action: () => Promise<unknown>, done: string) => {
    setBusyId(id)
    setActionError(null)
    setNotice('')
    try {
      await action()
      setNotice(done)
      await queryClient.invalidateQueries({ queryKey })
    } catch (err) {
      if (isCloudSessionError(err)) setCloudSignInRequested(true)
      else {
        countdown.arm(err)
        setActionError(err)
      }
      if (err instanceof TeamApiError && err.status === 409) await queryClient.invalidateQueries({ queryKey })
    }
    setBusyId('')
  }
  const invited = (email: string) => { setNotice(`Invitation sent to ${email}.`); void queryClient.invalidateQueries({ queryKey }) }
  /** The header's Invite someone: opens the dialog, or moves focus to the password field while Cloud needs it. */
  const openInvite = () => {
    if (!cloudSignInNeeded) {
      setInviteOpen(true)
      return
    }
    const field = document.getElementById(CLOUD_PASSWORD_ID)
    field?.scrollIntoView?.({ block: 'center' })
    field?.focus()
  }
  /** Assistant password accepted: the Cloud session cookie is set, so the invitations are read again. */
  const cloudSignedIn = () => {
    setCloudSignInRequested(false)
    void queryClient.invalidateQueries({ queryKey })
  }
  return {
    tenant, tenantLoading, tenantError, retryTenant, inviteOpen, setInviteOpen, openInvite, notice, busyId, run, invited,
    invitations: data, isLoading, error, refetch, listError: cloudSignInNeeded ? null : (error ?? actionError), remaining: countdown.remaining,
    cloudSignInNeeded, cloudSignedIn, requestCloudSignIn: () => setCloudSignInRequested(true),
  }
}
export type TeamInvitationsState = ReturnType<typeof useTeamInvitations>
