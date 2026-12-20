// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type * as CloudSignIn from '@/lib/api/cloud-signin'
import { CloudSignInForm } from './cloud-sign-in-form'

const openTenantWorkspace = vi.fn()
vi.mock('@/lib/api/cloud-signin', async (orig) => ({
  ...(await orig<typeof CloudSignIn>()),
  openTenantWorkspace: (tenant: string, returnTo: string) => openTenantWorkspace(tenant, returnTo),
}))

interface Reply { status: number; body: unknown }
let calls: { url: string; method: string; body?: unknown }[]
let reply: Reply | null
let handoff: Reply

beforeEach(() => {
  calls = []; openTenantWorkspace.mockReset()
  reply = null
  handoff = { status: 200, body: {} }
  globalThis.fetch = vi.fn((url: RequestInfo | URL, init?: RequestInit) => {
    const path = String(url)
    calls.push({ url: path, method: init?.method ?? 'GET', body: init?.body ? JSON.parse(String(init.body)) : undefined })
    const next = path.includes('/api/auth/cloud/handoff') ? handoff : reply ?? { status: 500, body: { error: 'down' } }
    return Promise.resolve(new Response(JSON.stringify(next.body), { status: next.status, headers: { 'Content-Type': 'application/json' } }))
  })
})
afterEach(() => { cleanup(); vi.restoreAllMocks() })

async function signIn() {
  const user = userEvent.setup()
  await user.type(screen.getByLabelText('Email'), 'retail@pkg-e2e.local')
  await user.type(screen.getByLabelText('Password'), 'secret-pass')
  await user.click(screen.getByRole('button', { name: 'Sign in' }))
}

describe('CloudSignInForm', () => {
  it('signs in, redeems the handoff code on the tenant, then opens the workspace', async () => {
    reply = { status: 200, body: { tenant_id: 'frut-305a', hostname: 'frut.example', handoff_code: 'one-time' } }
    handoff = { status: 200, body: { data: {} } }
    render(<CloudSignInForm returnTo="/workspace/sales" />)
    await signIn()
    await waitFor(() => expect(openTenantWorkspace).toHaveBeenCalledWith('frut-305a', '/workspace/sales'))
    const handoffCall = calls.find((c) => c.url.endsWith('/s/frut-305a/api/auth/cloud/handoff'))
    expect(handoffCall).toMatchObject({ method: 'POST', body: { code: 'one-time' } })
    expect(calls[0].body).toEqual({ email: 'retail@pkg-e2e.local', password: 'secret-pass' })
  })

  it('falls back to the hostname when Cloud sends no tenant id', async () => {
    reply = { status: 200, body: { hostname: 'frut.example', handoff_code: 'c1' } }
    render(<CloudSignInForm returnTo="/workspace" />)
    await signIn()
    await waitFor(() => expect(openTenantWorkspace).toHaveBeenCalledWith('frut.example', '/workspace'))
  })

  it.each([
    ['202 workspace_provisioning', { status: 202, body: { status: 'workspace_provisioning' } }, 'Your workspace is still being set up. Try again in a minute.'],
    ['401 bad credentials', { status: 401, body: { error: 'invalid credentials' } }, 'That email and password don’t match a Assistant account.'],
    ['400 with a plain message', { status: 400, body: { error: 'invalid request' } }, 'invalid request'],
    ['500 without a message', { status: 500, body: {} }, 'We couldn’t sign you in. Try again in a moment.'],
  ])('shows a plain message for %s and never raw JSON', async (_name, next, message) => {
    reply = next
    render(<CloudSignInForm returnTo="/workspace" />)
    await signIn()
    expect(await screen.findByText(message)).toBeTruthy()
    expect(screen.queryByText(/\{/)).toBeNull()
    expect(openTenantWorkspace).not.toHaveBeenCalled()
    const password = screen.getByLabelText('Password')
    expect(password instanceof HTMLInputElement && password.value).toBe('')
  })

  it('explains a failed connection in plain words', async () => {
    globalThis.fetch = vi.fn(() => Promise.reject(new TypeError('Failed to fetch')))
    render(<CloudSignInForm returnTo="/workspace" />)
    await signIn()
    expect(await screen.findByText(/couldn’t connect to your workspace/)).toBeTruthy()
  })

  it('names the form by its title', () => {
    render(<CloudSignInForm title="Sign in with your Assistant account" returnTo="/workspace" />)
    expect(screen.getByRole('form', { name: 'Sign in with your Assistant account' })).toBeTruthy()
  })
})
