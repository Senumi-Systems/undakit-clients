// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemberActions } from './MemberActions'
import { removeRetry } from '@/lib/api/team'
import { UndakitApiError } from '@/lib/api/client'
import type { User } from '@/lib/api/system'

vi.mock('@/components/ui/select-field', async () => (await import('@/test/native-select-stub')).nativeSelectModule)

const roles = [{ name: 'Owner' }, { name: 'Manager' }, { name: 'Administrator' }, { name: 'Cashier' }]
const updateUser = vi.fn()
vi.mock('@/lib/api/system', () => ({ fetchRoles: async () => roles, updateUser: (...args: unknown[]) => updateUser(...args) }))

const member: User = { name: 'sub-1', email: 'amina@duka.co.ke', full_name: 'Amina Wanjiru', roles: ['Cashier'], enabled: true, created: '', modified: '' }
let requests: { url: string; method: string; key: string | null }[]
let replies: { status: number; body?: unknown }[]
const onNotice = vi.fn()
const invalidate = vi.fn()

function renderActions(over: Partial<{ member: User; isSelf: boolean; tenant: string | null }> = {}) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  client.invalidateQueries = invalidate
  return render(
    <QueryClientProvider client={client}>
      <MemberActions member={over.member ?? member} isSelf={over.isSelf ?? false} tenant={over.tenant === undefined ? 'shop-1' : over.tenant} onNotice={onNotice} />
    </QueryClientProvider>,
  )
}
async function pick(user: ReturnType<typeof userEvent.setup>, item: RegExp) {
  await user.click(screen.getByRole('button', { name: /actions for amina/i }))
  await user.click(await screen.findByRole('menuitem', { name: item }))
  return screen.findByRole('dialog')
}
const keys = () => requests.map((r) => r.key)

beforeEach(() => {
  window.history.pushState({}, '', '/s/shop-1/workspace/admin/users')
  requests = []
  replies = [{ status: 200, body: { data: { subject: 'sub-1', operation_id: 'op', removed: true } } }]
  updateUser.mockReset().mockResolvedValue(member)
  onNotice.mockReset()
  invalidate.mockReset()
  removeRetry.delayMs = 0
  globalThis.fetch = vi.fn(async (url: RequestInfo | URL, init?: RequestInit) => {
    requests.push({ url: String(url), method: init?.method ?? 'GET', key: new Headers(init?.headers).get('Idempotency-Key') })
    const reply = replies[Math.min(requests.length - 1, replies.length - 1)]
    return new Response(JSON.stringify(reply.body ?? {}), { status: reply.status })
  }) as typeof fetch
})
afterEach(cleanup)

describe('member menu', () => {
  it('offers change role, disable and remove for a member, and enable for a disabled one', async () => {
    const user = userEvent.setup()
    const { unmount } = renderActions()
    await user.click(screen.getByRole('button', { name: /actions for amina/i }))
    expect((await screen.findAllByRole('menuitem')).map((i) => i.textContent)).toEqual(['Change role', 'Disable access', 'Remove from team'])
    unmount()
    renderActions({ member: { ...member, enabled: false } })
    await user.click(screen.getByRole('button', { name: /actions for amina/i }))
    expect((await screen.findAllByRole('menuitem')).map((i) => i.textContent)).toContain('Enable access')
  })

  it('offers nothing on your own row, and no removal for an owner row or without a tenant', async () => {
    const user = userEvent.setup()
    const own = renderActions({ isSelf: true })
    expect(screen.queryByRole('button', { name: /actions for/i })).toBeNull()
    own.unmount()
    const owner = renderActions({ member: { ...member, roles: ['Administrator'] } })
    await user.click(screen.getByRole('button', { name: /actions for amina/i }))
    expect((await screen.findAllByRole('menuitem')).map((i) => i.textContent)).not.toContain('Remove from team')
    owner.unmount()
    renderActions({ tenant: null })
    await user.click(screen.getByRole('button', { name: /actions for amina/i }))
    expect((await screen.findAllByRole('menuitem')).map((i) => i.textContent)).not.toContain('Remove from team')
  })
})

describe('change role', () => {
  it('offers assignable roles only, saves one role, refreshes and returns focus', async () => {
    const user = userEvent.setup()
    renderActions()
    const dialog = await pick(user, /change role/i)
    expect(within(dialog).getAllByRole('option').map((o) => o.textContent)).toEqual(['Choose a role', 'Cashier', 'Manager'])
    await user.selectOptions(within(dialog).getByLabelText('Role'), 'Manager')
    await user.click(within(dialog).getByRole('button', { name: /save role/i }))
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    expect(updateUser).toHaveBeenCalledWith('sub-1', { roles: ['Manager'], enabled: true })
    expect(invalidate).toHaveBeenCalledWith({ queryKey: ['admin', 'users'] })
    expect(onNotice).toHaveBeenCalledWith('Amina Wanjiru now has the Manager role.', false)
    await waitFor(() => expect(document.activeElement).toBe(screen.getByRole('button', { name: /actions for amina/i })))
  })

  it('shows the last Administrator refusal in the dialog', async () => {
    updateUser.mockRejectedValue(new UndakitApiError('refused', 'conflict', 409, undefined, { field: 'user.last_administrator' }))
    const user = userEvent.setup()
    renderActions()
    const dialog = await pick(user, /change role/i)
    await user.selectOptions(within(dialog).getByLabelText('Role'), 'Manager')
    await user.click(within(dialog).getByRole('button', { name: /save role/i }))
    expect((await within(dialog).findByRole('alert')).textContent).toMatch(/without an enabled Administrator/)
    expect(onNotice).not.toHaveBeenCalled()
  })
})

describe('disable and enable', () => {
  it('confirms, explains the immediate loss of access, then disables', async () => {
    const user = userEvent.setup()
    renderActions()
    const dialog = await pick(user, /disable access/i)
    expect(within(dialog).getByText(/loses access immediately/i)).toBeTruthy()
    expect(updateUser).not.toHaveBeenCalled()
    await user.click(within(dialog).getByRole('button', { name: /^disable access$/i }))
    await waitFor(() => expect(updateUser).toHaveBeenCalledWith('sub-1', { roles: ['Cashier'], enabled: false }))
    expect(onNotice).toHaveBeenCalledWith('Amina Wanjiru is disabled.', false)
  })

  it('enables a disabled member', async () => {
    const user = userEvent.setup()
    renderActions({ member: { ...member, enabled: false } })
    const dialog = await pick(user, /enable access/i)
    await user.click(within(dialog).getByRole('button', { name: /^enable access$/i }))
    await waitFor(() => expect(updateUser).toHaveBeenCalledWith('sub-1', { roles: ['Cashier'], enabled: true }))
  })

  it.each([
    ['user.self_disable', /cannot disable your own/i],
    ['user.last_administrator', /without an enabled Administrator/],
  ])('explains the %s refusal and refreshes the list', async (field, copy) => {
    updateUser.mockRejectedValue(new UndakitApiError('refused', 'conflict', 409, undefined, { field }))
    const user = userEvent.setup()
    renderActions()
    const dialog = await pick(user, /disable access/i)
    await user.click(within(dialog).getByRole('button', { name: /^disable access$/i }))
    expect((await within(dialog).findByRole('alert')).textContent).toMatch(copy)
    expect(invalidate).toHaveBeenCalled()
  })
})

describe('remove from team', () => {
  const confirmRemove = async (user: ReturnType<typeof userEvent.setup>) => {
    renderActions()
    const dialog = await pick(user, /remove from team/i)
    await user.click(within(dialog).getByRole('button', { name: /^remove from team$|retry/i }))
    return dialog
  }

  it('asks first, then sends one DELETE with an Idempotency-Key and refreshes', async () => {
    const user = userEvent.setup()
    renderActions()
    const dialog = await pick(user, /remove from team/i)
    expect(within(dialog).getByText(/loses access to this workspace/i)).toBeTruthy()
    expect(requests).toHaveLength(0)
    await user.click(within(dialog).getByRole('button', { name: /^remove from team$/i }))
    await waitFor(() => expect(onNotice).toHaveBeenCalledWith('Amina Wanjiru was removed from the team.', true))
    expect(requests).toHaveLength(1)
    expect(requests[0].method).toBe('DELETE')
    expect(requests[0].url).toMatch(/\/api\/cloud\/tenants\/shop-1\/members\/sub-1$/)
    expect(requests[0].key).toMatch(/\S{8,}/)
    expect(invalidate).toHaveBeenCalledWith({ queryKey: ['admin', 'users'] })
  })

  it('retries a 202 automatically with the same key, then succeeds', async () => {
    replies = [{ status: 202, body: { data: { operation_id: 'op', state: 'running', removed: false } } }, { status: 202, body: { data: {} } }, { status: 200, body: { data: { removed: true } } }]
    await confirmRemove(userEvent.setup())
    await waitFor(() => expect(onNotice).toHaveBeenCalled())
    expect(requests).toHaveLength(3)
    expect(new Set(keys()).size).toBe(1)
  })

  it('stops after bounded retries and offers a retry button that reuses the key', async () => {
    replies = [{ status: 202, body: { data: { removed: false } } }]
    const user = userEvent.setup()
    const dialog = await confirmRemove(user)
    expect(await within(dialog).findByText(/still being removed/i)).toBeTruthy()
    const attempts = requests.length
    expect(attempts).toBe(1 + removeRetry.attempts)
    replies = [{ status: 200, body: { data: { removed: true } } }]
    await user.click(within(dialog).getByRole('button', { name: /retry removal/i }))
    await waitFor(() => expect(onNotice).toHaveBeenCalled())
    expect(new Set(keys()).size).toBe(1)
  })

  it('uses a new key after a failed Engine operation (502 with new_idempotency_key)', async () => {
    replies = [{ status: 502, body: { error: 'x', retryable: true, new_idempotency_key: true } }]
    const user = userEvent.setup()
    const dialog = await confirmRemove(user)
    expect((await within(dialog).findByRole('alert')).textContent).toMatch(/nothing was changed/i)
    replies = [{ status: 200, body: { data: { removed: true } } }]
    await user.click(within(dialog).getByRole('button', { name: /try again/i }))
    await waitFor(() => expect(onNotice).toHaveBeenCalled())
    expect(keys()[0]).not.toBe(keys()[1])
  })

  it('keeps the same key after a 503 and says access was already revoked', async () => {
    replies = [{ status: 503, body: { error: 'x', retryable: true } }]
    const user = userEvent.setup()
    const dialog = await confirmRemove(user)
    expect((await within(dialog).findByRole('alert')).textContent).toMatch(/access was already revoked/i)
    replies = [{ status: 200, body: { data: { removed: true } } }]
    await user.click(within(dialog).getByRole('button', { name: /try again/i }))
    await waitFor(() => expect(onNotice).toHaveBeenCalled())
    expect(keys()[0]).toBe(keys()[1])
  })

  it.each([
    [409, { error: 'at least one enabled Administrator must remain' }, /at least one enabled Administrator must remain/],
    [404, { error: 'member not found' }, /not a member of this organisation/i],
    [403, { error: 'no' }, /only owners and admins/i],
    [401, { error: 'no' }, /session has expired/i],
  ])('explains a %i', async (status, body, copy) => {
    replies = [{ status, body }]
    const dialog = await confirmRemove(userEvent.setup())
    expect((await within(dialog).findByRole('alert')).textContent).toMatch(copy)
    expect(onNotice).not.toHaveBeenCalled()
  })
})
