// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, cleanup, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { TeamInvitationAlerts, TeamInvitationRows, TeamInviteDialog } from './TeamInvitations'
import { useTeamInvitations } from './team-invitations-state'
import { assignableRoles, teamErrorMessage, TeamApiError } from '@/lib/api/team'
import type { Invitation } from '@/lib/api/team'
import { signInWithAssistant, AssistantSignInError } from '@/lib/api/cloud-signin'
import { useAuthStore } from '@/lib/auth-store'

vi.mock('@/components/ui/select-field', async () => (await import('@/test/native-select-stub')).nativeSelectModule)
vi.mock('@/lib/api/cloud-signin', async (original) => ({ ...(await original<object>()), signInWithAssistant: vi.fn(() => Promise.resolve({ tenant: 'site-1', handoffCode: 'x' })) }))

const roles = [
  { name: 'Owner', workspace_access: true, description: '' },
  { name: 'Manager', workspace_access: true, description: 'Runs the shop floor.' },
  { name: 'Administrator', workspace_access: true, description: 'Everything' },
  { name: 'Cashier', workspace_access: true, description: 'Takes payments and sells.' },
  { name: 'Packer', workspace_access: false, description: '' },
]
const engine = vi.hoisted(() => ({ catalog: async (): Promise<unknown> => ({ business_scope: { kind: 'tenant', tenant_id: 'site-1' } }) }))
vi.mock('@/lib/api/system', () => ({ fetchRoles: async () => roles, fetchApplicationCatalog: () => engine.catalog() }))

const inv = (over: Partial<Invitation>): Invitation => ({
  id: 'i1', email: 'amina@duka.co.ke', role: 'Cashier', status: 'pending', send_count: 1,
  last_sent_at: '2026-11-06T08:00:00Z', expires_at: '2026-11-13T08:00:00Z', created_at: '2026-11-06T08:00:00Z', ...over,
})

type Reply = { status?: number; body?: unknown; headers?: Record<string, string> }
let calls: { url: string; method: string; body?: unknown }[]
let replies: Record<string, Reply>

function mockCloud() {
  globalThis.fetch = vi.fn(async (url: RequestInfo | URL, init?: RequestInit) => {
    const method = init?.method ?? 'GET'
    calls.push({ url: String(url), method, body: init?.body ? JSON.parse(String(init.body)) : undefined })
    const key = `${method} ${String(url).replace(/^.*\/invitations/, '')}`
    const reply = replies[key] ?? { body: { data: [] } }
    return new Response(JSON.stringify(reply.body ?? {}), { status: reply.status ?? 200, headers: reply.headers })
  }) as typeof fetch
}

// Mirrors the Team page: the header's Invite someone action, the notices, then the list with invitation rows.
function TeamHarness() {
  const team = useTeamInvitations()
  return (
    <>
      <button type="button" onClick={team.openInvite} disabled={!team.tenant}>Invite someone</button>
      <TeamInvitationAlerts team={team} />
      <ul aria-label="People and invitations"><TeamInvitationRows team={team} /></ul>
      <TeamInviteDialog team={team} />
    </>
  )
}

function renderTeam() {
  return render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <TeamHarness />
    </QueryClientProvider>,
  )
}

async function openDialog(user: ReturnType<typeof userEvent.setup>) {
  await user.click(await screen.findByRole('button', { name: /^invite someone$/i }))
  return screen.findByRole('dialog')
}

async function submitInvite(user: ReturnType<typeof userEvent.setup>, email = 'new@duka.co.ke', role = 'Cashier') {
  const dialog = await openDialog(user)
  await user.type(within(dialog).getByLabelText('Email'), email)
  await user.selectOptions(within(dialog).getByLabelText('Role'), role)
  await user.click(within(dialog).getByRole('button', { name: /send invitation/i }))
  return dialog
}

beforeEach(() => {
  useAuthStore.setState({ user: { name: 'me', email: 'me@duka.co.ke', full_name: 'Me', roles: ['Administrator'] } } as never)
  window.history.pushState({}, '', '/s/shop-1/workspace/admin/users')
  calls = []
  engine.catalog = async () => ({ business_scope: { kind: 'tenant', tenant_id: 'site-1' } })
  replies = { 'GET ': { body: { data: [] } } }
  mockCloud()
})
afterEach(() => { cleanup(); vi.useRealTimers() })

describe('role list', () => {
  it('excludes Administrator and Owner and orders alphabetically', () => {
    expect(assignableRoles(roles).map((r) => r.name)).toEqual(['Cashier', 'Manager', 'Packer'])
  })

  it('offers only assignable roles in the dialog and explains the selected one', async () => {
    const user = userEvent.setup()
    renderTeam()
    const dialog = await openDialog(user)
    await waitFor(() => expect(within(dialog).getByRole('option', { name: 'Cashier' })).toBeTruthy())
    const names = within(dialog).getAllByRole('option').map((o) => o.textContent)
    expect(names).toEqual(['Choose a role', 'Cashier', 'Manager', 'Packer'])
    await user.selectOptions(within(dialog).getByLabelText('Role'), 'Cashier')
    expect(within(dialog).getByText('Takes payments and sells.')).toBeTruthy()
    await user.selectOptions(within(dialog).getByLabelText('Role'), 'Packer')
    expect(within(dialog).getByText('Workspace sign-in is not included for this role.')).toBeTruthy()
  })
})

describe('invite dialog', () => {
  it('validates email and role before calling Cloud', async () => {
    const user = userEvent.setup()
    renderTeam()
    const dialog = await openDialog(user)
    await user.type(within(dialog).getByLabelText('Email'), 'not-an-email')
    await user.click(within(dialog).getByRole('button', { name: /send invitation/i }))
    expect(within(dialog).getByText('Enter a valid email address.')).toBeTruthy()
    expect(within(dialog).getByText('Choose one role.')).toBeTruthy()
    expect(calls.filter((c) => c.method === 'POST')).toHaveLength(0)
  })

  it('posts exactly one role to the tenant route with the Cloud cookie and lists the result', async () => {
    const user = userEvent.setup()
    replies['POST '] = { status: 201, body: { data: inv({ id: 'i2', email: 'new@duka.co.ke' }) } }
    renderTeam()
    await submitInvite(user)
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    const post = calls.find((c) => c.method === 'POST')!
    expect(post.url).toMatch(/\/api\/cloud\/tenants\/site-1\/invitations$/)
    expect(post.body).toEqual({ email: 'new@duka.co.ke', role: 'Cashier' })
    expect(vi.mocked(fetch).mock.calls[0][1]).toMatchObject({ credentials: 'include' })
    expect(await screen.findByText('Invitation sent to new@duka.co.ke.')).toBeTruthy()
  })

  const cases: [string, Reply, RegExp][] = [
    ['400', { status: 400, body: { error: 'bad' } }, /valid email address and choose a role/],
    ['403', { status: 403, body: { error: 'no' } }, /Only owners and admins can invite/],
    ['404', { status: 404, body: { error: 'no' } }, /not found in your Undakit Cloud organization/],
    ['409 already a member', { status: 409, body: { error: 'x', problems: [{ code: 'member.already_exists', message: 'm' }] } }, /already a member/],
    ['409 email in use', { status: 409, body: { error: 'x', problems: [{ code: 'member.email_in_use', message: 'm' }] } }, /already belongs to an existing user/],
    ['422 role.unknown', { status: 422, body: { error: 'x', problems: [{ code: 'role.unknown', message: 'm' }] } }, /role no longer exists/],
    ['422 other problem', { status: 422, body: { error: 'x', problems: [{ code: 'role.weird', message: 'Role is odd.' }] } }, /Role is odd\./],
    ['502', { status: 502, body: { error: 'mail', retryable: true } }, /could not be sent/],
    ['503', { status: 503, body: { error: 'old' } }, /not available for this workspace yet/],
  ]
  it.each(cases)('shows clear copy for %s', async (_name, reply, expected) => {
    const user = userEvent.setup()
    replies['POST '] = reply
    renderTeam()
    const dialog = await submitInvite(user)
    expect((await within(dialog).findByRole('alert')).textContent).toMatch(expected)
    expect(screen.getByRole('dialog')).toBeTruthy()
  })

  it('asks for the Assistant password in a panel instead of a dead-end error on 401, prefilled with the signed-in email', async () => {
    const user = userEvent.setup()
    replies['POST '] = { status: 401, body: {} }
    renderTeam()
    await submitInvite(user)
    const panel = await screen.findByRole('region', { name: 'Confirm your Assistant password to invite people' })
    expect(within(panel).getByLabelText('Email')).toHaveProperty('value', 'me@duka.co.ke')
    expect(within(panel).queryByRole('button', { name: 'Retry' })).toBeNull()
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it('Continue confirms the password, then reads the invitations again', async () => {
    const user = userEvent.setup()
    replies['GET '] = { status: 401, body: {} }
    renderTeam()
    await screen.findByRole('region', { name: /confirm your assistant password/i })
    replies['GET '] = { body: { data: [inv({})] } }
    await user.type(screen.getByLabelText('Password'), 'secret-pass')
    await user.click(screen.getByRole('button', { name: 'Continue' }))
    expect(signInWithAssistant).toHaveBeenCalledWith('me@duka.co.ke', 'secret-pass')
    expect(await screen.findByText('amina@duka.co.ke')).toBeTruthy()
    expect(screen.queryByRole('region', { name: /confirm your assistant password/i })).toBeNull()
  })

  it('shows the wrong-password message and keeps the panel', async () => {
    const user = userEvent.setup()
    replies['GET '] = { status: 401, body: {} }
    vi.mocked(signInWithAssistant).mockRejectedValueOnce(new AssistantSignInError(401, 'That email and password don’t match a Assistant account.'))
    renderTeam()
    await screen.findByRole('region', { name: /confirm your assistant password/i })
    await user.type(screen.getByLabelText('Password'), 'wrong')
    await user.click(screen.getByRole('button', { name: 'Continue' }))
    expect((await screen.findByRole('alert')).textContent).toBe('That email and password don’t match a Assistant account.')
    expect(screen.getByRole('region', { name: /confirm your assistant password/i })).toBeTruthy()
  })

  it('shows a network message under the button when Assistant cannot be reached', async () => {
    const user = userEvent.setup()
    replies['GET '] = { status: 401, body: {} }
    vi.mocked(signInWithAssistant).mockRejectedValueOnce(new AssistantSignInError(0, 'Failed to fetch'))
    renderTeam()
    await screen.findByRole('region', { name: /confirm your assistant password/i })
    await user.type(screen.getByLabelText('Password'), 'pw')
    await user.click(screen.getByRole('button', { name: 'Continue' }))
    expect((await screen.findByRole('alert')).textContent).toBe("Couldn't reach Assistant. Try again.")
  })

  it('the header Invite someone focuses the password field instead of opening the dialog while Cloud needs it', async () => {
    const user = userEvent.setup()
    replies['GET '] = { status: 401, body: {} }
    renderTeam()
    await screen.findByRole('region', { name: /confirm your assistant password/i })
    await user.click(screen.getByRole('button', { name: /^invite someone$/i }))
    expect(document.activeElement).toBe(screen.getByLabelText('Password'))
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it('shows a Retry-After countdown on 429 and blocks resubmission until it ends', async () => {
    const user = userEvent.setup()
    replies['POST '] = { status: 429, body: { error: 'limit' }, headers: { 'Retry-After': '120' } }
    renderTeam()
    const dialog = await submitInvite(user)
    expect((await within(dialog).findByRole('alert')).textContent).toContain('Try again in 2 min')
    expect((within(dialog).getByRole('button', { name: /send invitation/i }) as HTMLButtonElement).disabled).toBe(true)
  })

  it('counts the 429 wait down once a second', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true })
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
    replies['POST '] = { status: 429, body: {}, headers: { 'Retry-After': '3' } }
    renderTeam()
    const dialog = await submitInvite(user)
    expect((await within(dialog).findByRole('alert')).textContent).toContain('3 s')
    await act(async () => { await vi.advanceTimersByTimeAsync(3100) })
    expect(within(dialog).getByRole('alert').textContent).toContain('You can try again now.')
    expect((within(dialog).getByRole('button', { name: /send invitation/i }) as HTMLButtonElement).disabled).toBe(false)
  })

  it('reports an unreachable Cloud (for example a blocked session cookie)', () => {
    expect(teamErrorMessage(new TeamApiError('x', 0))).toMatch(/could not be reached from this address/)
  })
})

describe('pending invitations', () => {
  const list = [
    inv({}),
    inv({ id: 'i3', email: 'old@duka.co.ke', status: 'expired', role: 'Manager' }),
    inv({ id: 'i4', email: 'bad@duka.co.ke', status: 'failed', failure_reason: 'role no longer exists' }),
  ]

  it('renders status, role, expiry, sends and failure reason', async () => {
    replies['GET '] = { body: { data: list } }
    renderTeam()
    const items = await screen.findAllByRole('listitem')
    expect(items).toHaveLength(3)
    expect(within(items[0]).getByText(/pending/)).toBeTruthy()
    expect(items[0].textContent).toMatch(/Cashier/)
    expect(items[0].textContent).toMatch(/Invited/)
    expect(within(items[1]).getByText(/expired/)).toBeTruthy()
    expect(items[2].textContent).toContain('role no longer exists')
    expect(within(items[2]).queryByRole('button')).toBeNull()
    expect(within(items[1]).queryByRole('button', { name: /cancel invitation/i })).toBeNull()
  })

  it('shows loading, then no invitation rows when there are none', async () => {
    renderTeam()
    expect(screen.getByText('Loading invitations...')).toBeTruthy()
    await waitFor(() => expect(screen.queryByText('Loading invitations...')).toBeNull())
    expect(screen.queryAllByRole('listitem')).toHaveLength(0)
  })

  it('resends and revokes through the Cloud routes', async () => {
    const user = userEvent.setup()
    replies['GET '] = { body: { data: list } }
    replies['POST /i1/resend'] = { body: { data: inv({ send_count: 2 }) } }
    replies['POST /i1/revoke'] = { body: { data: { id: 'i1', status: 'revoked' } } }
    renderTeam()
    await user.click(await screen.findByRole('button', { name: /resend invitation to amina/i }))
    expect(await screen.findByText('Invitation re-sent to amina@duka.co.ke.')).toBeTruthy()
    await user.click(screen.getByRole('button', { name: /cancel invitation to amina/i }))
    expect(await screen.findByText('Invitation to amina@duka.co.ke revoked.')).toBeTruthy()
    expect(calls.filter((c) => c.method === 'POST').map((c) => c.url.replace(/^.*invitations/, ''))).toEqual(['/i1/resend', '/i1/revoke'])
  })

  it('shows a resend error and refreshes the list on 409', async () => {
    const user = userEvent.setup()
    replies['GET '] = { body: { data: list } }
    replies['POST /i1/resend'] = { status: 409, body: { error: 'x' } }
    renderTeam()
    await user.click(await screen.findByRole('button', { name: /resend invitation to amina/i }))
    expect((await screen.findByRole('alert')).textContent).toMatch(/being accepted or has already changed/)
    await waitFor(() => expect(calls.filter((c) => c.method === 'GET').length).toBeGreaterThan(1))
  })

  it('explains a list failure with Retry', async () => {
    replies['GET '] = { status: 403, body: { error: 'x' } }
    renderTeam()
    expect((await screen.findByRole('alert')).textContent).toMatch(/Only owners and admins/)
    expect(screen.getAllByRole('alert')).toHaveLength(1)
    expect(screen.getByRole('button', { name: 'Retry' })).toBeTruthy()
  })
})

describe('tenant source', () => {
  const urls = () => calls.map((c) => c.url)

  it('calls Cloud with the Engine tenant id, not the hostname in the /s/ path', async () => {
    window.history.pushState({}, '', '/s/t34-invite-shop-9397d88677cb7c99/workspace/admin/users')
    engine.catalog = async () => ({ business_scope: { kind: 'tenant', tenant_id: 'site-1793930424098251187' } })
    renderTeam()
    await waitFor(() => expect(urls()).toHaveLength(1))
    expect(urls()[0]).toMatch(/\/api\/cloud\/tenants\/site-1793930424098251187\/invitations$/)
  })

  it('uses the Engine tenant id when the path is the tenant id itself and when there is no /s/ prefix', async () => {
    window.history.pushState({}, '', '/s/site-1/workspace/admin/users')
    const { unmount } = renderTeam()
    await waitFor(() => expect(urls()).toHaveLength(1))
    expect(urls()[0]).toMatch(/\/tenants\/site-1\/invitations$/)
    unmount()
    calls = []
    window.history.pushState({}, '', '/workspace/admin/users')
    renderTeam()
    await waitFor(() => expect(urls()).toHaveLength(1))
    expect(urls()[0]).toMatch(/\/tenants\/site-1\/invitations$/)
  })

  it('shows a clear error and makes no Cloud call when the tenant id cannot be resolved', async () => {
    engine.catalog = async () => { throw new Error('Module catalog is unavailable') }
    renderTeam()
    expect((await screen.findByRole('alert')).textContent).toMatch(/could not identify this workspace/i)
    expect((screen.getByRole('button', { name: /^invite someone$/i }) as HTMLButtonElement).disabled).toBe(true)
    expect(calls).toHaveLength(0)
  })
})
