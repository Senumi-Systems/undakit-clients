// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, cleanup, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import InviteAcceptPage from './invite'
import { forgetInviteToken } from '@/lib/api/invitations'

const goToWorkspace = vi.fn()
vi.mock('@/lib/api/invitations', async (orig) => ({ ...(await orig<typeof import('@/lib/api/invitations')>()), goToWorkspace: (tenant?: string) => goToWorkspace(tenant) }))

const TOKEN = 'raw-secret-token'
const lookupOk = { data: { organization_name: 'Duka Group', tenant_hostname: 'duka.example', role: 'Cashier', email: 'amina@duka.example' } }
const accepted = { user: { id: 'u1' }, organization_id: 'o1', tenant_id: 'site-duka-123', hostname: 'duka.example', handoff_code: 'hand-code' }

type Reply = { status?: number; body?: unknown; headers?: Record<string, string> }
let calls: { url: string; method: string; body?: unknown }[]
let replies: Record<string, Reply[]>
const reply = (key: string, ...list: Reply[]) => { replies[key] = list }

beforeEach(() => {
  calls = []; replies = {}; goToWorkspace.mockReset()
  window.history.pushState({}, '', `/workspace/auth/invite?token=${TOKEN}`)
  vi.spyOn(console, 'log'); vi.spyOn(console, 'error').mockImplementation(() => undefined)
  globalThis.fetch = vi.fn(async (url: RequestInfo | URL, init?: RequestInit) => {
    const method = init?.method ?? 'GET'
    const path = String(url).replace(/^https?:\/\/[^/]+/, '').replace(/\?.*$/, '')
    calls.push({ url: String(url), method, body: init?.body ? JSON.parse(String(init.body)) : undefined })
    const queue = replies[`${method} ${path}`] ?? []
    const next = queue.length > 1 ? queue.shift()! : queue[0] ?? { status: 404, body: {} }
    return new Response(JSON.stringify(next.body ?? {}), { status: next.status ?? 200, headers: next.headers })
  }) as typeof fetch
})
afterEach(() => { cleanup(); forgetInviteToken(); vi.useRealTimers(); vi.restoreAllMocks() })

const LOOKUP = 'GET /api/cloud/invitations/lookup'
const ACCEPT = 'POST /api/cloud/invitations/accept'
const HANDOFF = 'POST /s/site-duka-123/api/auth/cloud/handoff'
const mount = () => render(<QueryClientProvider client={new QueryClient()}><InviteAcceptPage /></QueryClientProvider>)

async function join(user = userEvent.setup(), name = 'Amina Otieno') {
  await user.type(await screen.findByLabelText('Full name'), name)
  await user.click(screen.getByRole('button', { name: 'Join' }))
}

describe('accept invitation page', () => {
  it('removes the token from the URL and keeps it out of console output', async () => {
    reply(LOOKUP, { body: lookupOk })
    mount()
    expect(window.location.search).toBe('')
    expect(window.location.href).not.toContain(TOKEN)
    await screen.findByLabelText('Full name')
    expect(calls[0].url).toContain(`token=${TOKEN}`)
    expect(JSON.stringify([console.log, console.error].map((s) => vi.mocked(s).mock.calls))).not.toContain(TOKEN)
  })

  it('shows who invited you, a read-only email and focuses the name field', async () => {
    reply(LOOKUP, { body: lookupOk })
    mount()
    expect(await screen.findByText('Duka Group invited you to duka.example as Cashier.')).toBeTruthy()
    expect((screen.getByLabelText('Email') as HTMLInputElement).readOnly).toBe(true)
    expect((screen.getByLabelText('Email') as HTMLInputElement).value).toBe('amina@duka.example')
    await waitFor(() => expect(document.activeElement).toBe(screen.getByLabelText('Full name')))
    expect((screen.getByRole('button', { name: 'Join' }) as HTMLButtonElement).disabled).toBe(true)
  })

  it.each([
    ['no token in the link', ''],
    ['an unknown, expired or used token', TOKEN],
  ])('asks for a new invitation for %s', async (_name, token) => {
    window.history.pushState({}, '', `/workspace/auth/invite${token ? `?token=${token}` : ''}`)
    reply(LOOKUP, { status: 404, body: { error: 'x', code: 'invitation.invalid' } })
    mount()
    expect(await screen.findByText('This link no longer works')).toBeTruthy()
    expect(screen.getByRole('alert').textContent).toContain('send a new invitation')
    expect(screen.queryByRole('button', { name: 'Join' })).toBeNull()
  })

  it('counts down a rate limit on lookup and offers a retry button after', async () => {
    reply(LOOKUP, { status: 429, headers: { 'Retry-After': '2' }, body: {} }, { body: lookupOk })
    mount()
    const wait = await screen.findByRole('button', { name: /try again in 2 s/i })
    expect((wait as HTMLButtonElement).disabled).toBe(true)
    const retry = await screen.findByRole('button', { name: 'Try again' }, { timeout: 3500 })
    await userEvent.click(retry)
    expect(await screen.findByLabelText('Full name')).toBeTruthy()
  })

  it('retries lookup when Cloud is unreachable (502)', async () => {
    reply(LOOKUP, { status: 502, body: { retryable: true } }, { body: lookupOk })
    mount()
    await userEvent.click(await screen.findByRole('button', { name: 'Try again' }))
    expect(await screen.findByLabelText('Full name')).toBeTruthy()
  })

  it('accepts with the name only, redeems the handoff code on the tenant and opens the workspace', async () => {
    reply(LOOKUP, { body: lookupOk }); reply(ACCEPT, { body: accepted }); reply(HANDOFF, { body: { data: { name: 'u1' } } })
    mount()
    await join()
    await waitFor(() => expect(goToWorkspace).toHaveBeenCalledTimes(1))
    expect(goToWorkspace).toHaveBeenCalledWith('site-duka-123')
    expect(calls.find((c) => c.method === 'POST' && c.url.includes('/accept'))?.body).toEqual({ token: TOKEN, full_name: 'Amina Otieno' })
    expect(calls.find((c) => c.url.includes('/api/auth/cloud/handoff'))?.url).toContain('/s/site-duka-123/api/auth/cloud/handoff')
    expect(calls.find((c) => c.url.includes('/api/auth/cloud/handoff'))?.body).toEqual({ code: 'hand-code' })
  })

  it('resumes by repeating the same request while Cloud answers 202, then signs in', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true })
    reply(LOOKUP, { body: lookupOk }); reply(ACCEPT, { status: 202, body: { status: 'accepting', retryable: true } }, { body: accepted }); reply(HANDOFF, { body: { data: {} } })
    mount()
    await join(userEvent.setup({ advanceTimers: vi.advanceTimersByTime }))
    expect(await screen.findByText(/setting up your access/i)).toBeTruthy()
    await act(() => vi.advanceTimersByTimeAsync(1100))
    await waitFor(() => expect(goToWorkspace).toHaveBeenCalled())
    const accepts = calls.filter((c) => c.url.includes('/accept'))
    expect(accepts).toHaveLength(2)
    expect(accepts[1].body).toEqual(accepts[0].body)
  })

  it('stops retrying a stuck 202 with a clear message and a way to continue', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true })
    reply(LOOKUP, { body: lookupOk }); reply(ACCEPT, { status: 202, body: { status: 'accepting' } })
    mount()
    await join(userEvent.setup({ advanceTimers: vi.advanceTimersByTime }))
    await act(() => vi.advanceTimersByTimeAsync(30000))
    expect(await screen.findByText('This is taking longer than usual')).toBeTruthy()
    expect(calls.filter((c) => c.url.includes('/accept')).length).toBe(7)
    expect(screen.getByRole('button', { name: 'Try again' })).toBeTruthy()
  })

  it.each([
    ['invitation.invalid', 404, 'This link no longer works'],
    ['invitation.account_unverified', 409, 'This email needs to be confirmed first'],
    ['invitation.failed', 409, 'We could not add you to the workspace'],
  ])('explains %s without a retry', async (code, status, title) => {
    reply(LOOKUP, { body: lookupOk }); reply(ACCEPT, { status, body: { error: 'x', code } })
    mount()
    await join()
    expect(await screen.findByText(title)).toBeTruthy()
    expect(screen.queryByRole('button', { name: /try again|join/i })).toBeNull()
  })

  it('offers sign-out for the wrong Cloud account and then lets the person join again', async () => {
    reply(LOOKUP, { body: lookupOk }); reply(ACCEPT, { status: 409, body: { code: 'invitation.wrong_account' } }, { body: accepted }); reply(HANDOFF, { body: { data: {} } })
    reply('POST /api/cloud/auth/signout', { body: {} })
    mount()
    const user = userEvent.setup()
    await join(user)
    await user.click(await screen.findByRole('button', { name: 'Sign out of the other account' }))
    await user.click(await screen.findByRole('button', { name: 'Join' }))
    await waitFor(() => expect(goToWorkspace).toHaveBeenCalled())
    expect(calls.some((c) => c.url.endsWith('/api/cloud/auth/signout'))).toBe(true)
  })

  it('shows a countdown for 429 on accept and keeps the name', async () => {
    reply(LOOKUP, { body: lookupOk }); reply(ACCEPT, { status: 429, headers: { 'Retry-After': '30' }, body: {} })
    mount()
    await join()
    expect(await screen.findByRole('button', { name: /try again in 30 s/i })).toBeTruthy()
    expect((screen.getByLabelText('Full name') as HTMLInputElement).value).toBe('Amina Otieno')
  })

  it('retries accept after a 502', async () => {
    reply(LOOKUP, { body: lookupOk }); reply(ACCEPT, { status: 502, body: { retryable: true } }, { body: accepted }); reply(HANDOFF, { body: { data: {} } })
    mount()
    const user = userEvent.setup()
    await join(user)
    await user.click(await screen.findByRole('button', { name: 'Try again' }))
    await waitFor(() => expect(goToWorkspace).toHaveBeenCalled())
  })

  it('keeps the form and asks for a valid name on 400', async () => {
    reply(LOOKUP, { body: lookupOk }); reply(ACCEPT, { status: 400, body: { error: 'bad' } })
    mount()
    await join()
    expect(await screen.findByText('Check your name')).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Join' })).toBeTruthy()
  })

  it('points to sign-in when joined but the workspace sign-in fails', async () => {
    reply(LOOKUP, { body: lookupOk }); reply(ACCEPT, { body: accepted }); reply(HANDOFF, { status: 401, body: { error: 'expired' } })
    mount()
    await join()
    expect(await screen.findByText('You have joined, but we could not sign you in')).toBeTruthy()
    expect(screen.getByRole('link', { name: 'Go to sign in' })).toBeTruthy()
    expect(goToWorkspace).not.toHaveBeenCalled()
  })

  it('sends someone who joined with a prepared-sign-in failure (503 accepted) to sign in', async () => {
    reply(LOOKUP, { body: lookupOk }); reply(ACCEPT, { status: 503, body: { error: 'x', accepted: true } })
    mount()
    await join()
    expect(await screen.findByText('You have joined, but we could not sign you in')).toBeTruthy()
  })
})

describe('inside the router', () => {
  it('renders without React state-update-during-render errors', async () => {
    const { createRootRoute, createRoute, createRouter, createBrowserHistory, RouterProvider } = await import('@tanstack/react-router')
    reply(LOOKUP, { body: lookupOk })
    const root = createRootRoute()
    const invite = createRoute({ getParentRoute: () => root, path: '/workspace/auth/invite', component: InviteAcceptPage })
    const router = createRouter({ routeTree: root.addChildren([invite]), history: createBrowserHistory() })
    render(<QueryClientProvider client={new QueryClient()}><RouterProvider router={router} /></QueryClientProvider>)
    await screen.findByLabelText('Full name')
    expect(window.location.search).toBe('')
    expect(vi.mocked(console.error).mock.calls.map((c) => String(c[0]))).toEqual([])
  })
})
