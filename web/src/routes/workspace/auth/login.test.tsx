// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import LoginPage from './login'
import { UndakitApiError } from '@/lib/api/client'
import * as authApi from '@/lib/api/auth'
import { useAuthStore } from '@/lib/auth-store'
import type * as CloudSignIn from '@/lib/api/cloud-signin'

vi.mock('@/lib/api/auth', async (orig) => ({ ...(await orig<typeof authApi>()), fetchDiscovery: vi.fn() }))
const openTenantWorkspace = vi.fn()
vi.mock('@/lib/api/cloud-signin', async (orig) => ({
  ...(await orig<typeof CloudSignIn>()),
  openTenantWorkspace: (tenant: string, returnTo: string) => { openTenantWorkspace(tenant, returnTo) },
}))

const fetchDiscovery = vi.mocked(authApi.fetchDiscovery)
const missing = () => new UndakitApiError('site_not_found', 'error', 404)
const mount = () => render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><LoginPage /></QueryClientProvider>)

function at(path: string) { window.history.pushState({}, '', path) }

beforeEach(() => {
  fetchDiscovery.mockReset()
  useAuthStore.setState({ providers: [], magicLinkEnabled: false, error: null, errorType: null })
  vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response('{}', { status: 200 }))
})
afterEach(() => { cleanup(); vi.restoreAllMocks() })

describe('login page sign-in states', () => {
  it('without a workspace in the address, offers only Assistant sign-in', async () => {
    at('/workspace/auth/login')
    fetchDiscovery.mockRejectedValue(missing())
    mount()
    expect(await screen.findByRole('heading', { name: 'Sign in to Assistant' })).toBeTruthy()
    expect(screen.getAllByLabelText('Password')).toHaveLength(1)
    expect(screen.queryByRole('button', { name: 'Email me a sign-in link' })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Sign in with your Assistant account' })).toBeNull()
  })

  it('names a workspace that does not exist and sends the person to Assistant sign-in', async () => {
    at('/s/frut/workspace/auth/login')
    fetchDiscovery.mockRejectedValue(missing())
    mount()
    expect(await screen.findByRole('heading', { name: 'We couldn’t find “frut”' })).toBeTruthy()
    expect(screen.getByText('Sign in and we’ll open the workspace you belong to.')).toBeTruthy()
    expect(screen.getAllByLabelText('Password')).toHaveLength(1)
    expect(screen.queryByRole('button', { name: 'Sign in with your Assistant account' })).toBeNull()
  })

  it('keeps the workspace form first for a known workspace, with Assistant sign-in under it', async () => {
    at('/s/frut-305a7ee6d6fd2c88/workspace/auth/login')
    fetchDiscovery.mockResolvedValue({ providers: [] })
    mount()
    expect(await screen.findByRole('button', { name: 'Sign in with your Assistant account' })).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Sign in' })).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Email me a sign-in link' })).toBeNull()
    await userEvent.click(screen.getByRole('button', { name: 'Sign in with your Assistant account' }))
    expect(screen.getByRole('heading', { name: 'Sign in with your Assistant account' })).toBeTruthy()
    expect(screen.getAllByLabelText('Password')).toHaveLength(2)
  })

  it('Assistant sign-in on the login page redeems the handoff on the tenant and then opens the workspace', async () => {
    at('/workspace/auth/login')
    fetchDiscovery.mockRejectedValue(missing())
    vi.mocked(globalThis.fetch).mockImplementation((url) => {
      const path = String(url)
      const body = path.endsWith('/api/cloud/auth/signin') ? JSON.stringify({ tenant_id: 'frut-305a', handoff_code: 'one-time' }) : '{}'
      return Promise.resolve(new Response(body, { status: 200 }))
    })
    mount()
    await userEvent.type(await screen.findByLabelText('Email'), 'retail@pkg-e2e.local')
    await userEvent.type(screen.getByLabelText('Password'), 'secret-pass')
    await userEvent.click(screen.getByRole('button', { name: 'Sign in' }))
    await vi.waitFor(() => expect(openTenantWorkspace).toHaveBeenCalledWith('frut-305a', expect.any(String)))
    const handoff = vi.mocked(globalThis.fetch).mock.calls.find(([url]) => String(url).endsWith('/s/frut-305a/api/auth/cloud/handoff'))
    expect(handoff?.[1]).toMatchObject({ method: 'POST', body: JSON.stringify({ code: 'one-time' }) })
  })

  it('shows a skeleton column while the workspace is being checked', () => {
    at('/s/frut-305a7ee6d6fd2c88/workspace/auth/login')
    fetchDiscovery.mockReturnValue(new Promise<never>(() => undefined))
    mount()
    expect(screen.getByRole('status', { name: 'Checking your workspace…' })).toBeTruthy()
  })

  it('never shows the raw site id as the workspace name', async () => {
    at('/s/frut-305a7ee6d6fd2c88/workspace/auth/login')
    fetchDiscovery.mockResolvedValue({ providers: [] })
    mount()
    await screen.findByRole('button', { name: 'Sign in' })
    expect(document.body.textContent).not.toContain('frut-305a')
  })

  it('shows the magic-link option only when discovery says magic_link is on', async () => {
    at('/s/frut-305a7ee6d6fd2c88/workspace/auth/login')
    fetchDiscovery.mockResolvedValue({
      providers: [{ name: 'password', label: 'Email & Password', status: 'supported' }],
      magic_link: true,
    })
    mount()
    expect(await screen.findByRole('button', { name: 'Email me a sign-in link' })).toBeTruthy()
  })
})
