// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { ReactNode } from 'react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import AdminUsersPage from './users'
import { fetchUsers, updateUser, type User } from '@/lib/api/system'
import { useAuthStore } from '@/lib/auth-store'

vi.mock('@tanstack/react-router', async (original) => ({
  ...(await original<object>()),
  Link: ({ to, className, children }: { to: string; className?: string; children: ReactNode }) => <a href={to} className={className}>{children}</a>,
}))

vi.mock('@/lib/api/system', async (original) => ({
  ...(await original<object>()),
  fetchUsers: vi.fn(),
  updateUser: vi.fn(),
  fetchApplicationCatalog: () => Promise.resolve({ business_scope: { kind: 'tenant', tenant_id: 'site-1' } }),
}))

const person = (name: string, roles: string[]): User => ({ name, email: `${name}@duka.co.ke`, full_name: `Person ${name}`, roles, enabled: true, created: '', modified: '' })

function renderTeam(users: User[]) {
  vi.mocked(fetchUsers).mockResolvedValue(users)
  const client = new QueryClient({ defaultOptions: { queries: { staleTime: Infinity, retry: false } } })
  client.setQueryData(['admin', 'users'], users)
  client.setQueryData(['admin', 'roles'], [{ name: 'Cashier' }, { name: 'Stock' }])
  render(<QueryClientProvider client={client}><AdminUsersPage /></QueryClientProvider>)
  return client
}

const rowBox = (name: string) => screen.getByRole<HTMLInputElement>('checkbox', { name: `Select Person ${name}` })
const bar = () => screen.queryByRole('region', { name: 'Selected people' })
const barIn = () => {
  const el = bar()
  if (!el) throw new Error('selection bar not shown')
  return el
}

beforeEach(() => {
  vi.mocked(updateUser).mockReset()
  vi.mocked(updateUser).mockResolvedValue(person('x', []))
  useAuthStore.setState({ user: { name: 'me', email: 'me@duka.co.ke', full_name: 'Owner', roles: ['Administrator'] } })
})
afterEach(() => { cleanup(); useAuthStore.setState({ user: null }) })

describe('Team selection', () => {
  it('gives each person a checkbox and shows no bar until someone is selected', () => {
    renderTeam([person('a', ['Cashier']), person('b', [])])
    expect(rowBox('a')).toBeTruthy()
    expect(bar()).toBeNull()
    fireEvent.click(rowBox('a'))
    expect(bar()?.textContent).toContain('1 selected')
    expect(within(barIn()).getByRole('button', { name: 'Add role' })).toBeTruthy()
    expect(within(barIn()).getByRole('button', { name: 'Remove role' })).toBeTruthy()
  })

  it('select all appears for two or more people and selects every one', () => {
    renderTeam([person('a', []), person('b', []), person('c', [])])
    const all = screen.getByRole<HTMLInputElement>('checkbox', { name: 'Select all people' })
    fireEvent.click(all)
    expect(bar()?.textContent).toContain('3 selected')
    expect(rowBox('b').checked).toBe(true)
    fireEvent.click(within(barIn()).getByRole('button', { name: 'Clear' }))
    expect(bar()).toBeNull()
  })

  it('hides select all for a single person', () => {
    renderTeam([person('a', [])])
    expect(screen.queryByRole('checkbox', { name: 'Select all people' })).toBeNull()
  })

  it('add role sends the union of current roles and the new one', async () => {
    renderTeam([person('a', ['Cashier'])])
    fireEvent.click(rowBox('a'))
    fireEvent.click(within(barIn()).getByRole('button', { name: 'Add role' }))
    fireEvent.click(screen.getByRole('menuitem', { name: 'Stock' }))
    await waitFor(() => expect(updateUser).toHaveBeenCalledWith('a', { roles: ['Cashier', 'Stock'] }))
    await waitFor(() => expect(bar()).toBeNull())
  })

  it('remove role keeps the other roles', async () => {
    renderTeam([person('a', ['Cashier', 'Stock'])])
    fireEvent.click(rowBox('a'))
    fireEvent.click(within(barIn()).getByRole('button', { name: 'Remove role' }))
    fireEvent.click(screen.getByRole('menuitem', { name: 'Cashier' }))
    await waitFor(() => expect(updateUser).toHaveBeenCalledWith('a', { roles: ['Stock'] }))
  })

  it('a failed person stays selected and the others clear', async () => {
    vi.mocked(updateUser).mockImplementation((name) => (name === 'b' ? Promise.reject(new Error('Role list is locked')) : Promise.resolve(person(name, []))))
    renderTeam([person('a', []), person('b', [])])
    fireEvent.click(screen.getByRole('checkbox', { name: 'Select all people' }))
    fireEvent.click(within(barIn()).getByRole('button', { name: 'Add role' }))
    fireEvent.click(screen.getByRole('menuitem', { name: 'Cashier' }))
    await waitFor(() => expect(bar()?.textContent).toContain('1 selected'))
    expect(rowBox('b').checked).toBe(true)
    expect(rowBox('a').checked).toBe(false)
  })
})
