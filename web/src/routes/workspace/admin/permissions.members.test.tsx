// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import AdminPermissionsPage from './permissions'
import { updateUser, type Permission, type User } from '@/lib/api/system'
import { useAuthStore } from '@/lib/auth-store'

vi.mock('@/lib/api/system', async (original) => ({ ...(await original<object>()), updateUser: vi.fn() }))

const person = (name: string, roles: string[]): User => ({ name, email: `${name}@duka.co.ke`, full_name: `Person ${name}`, roles, enabled: true, created: '', modified: '' })

const users = [
  person('a', ['Cashier']),
  person('b', ['Cashier', 'Stock']),
  person('c', ['Stock']),
  person('me', ['Administrator']),
]

function renderPage() {
  const client = new QueryClient({ defaultOptions: { queries: { staleTime: Infinity, retry: false } } })
  client.setQueryData(['admin', 'roles'], [{ name: 'Administrator' }, { name: 'Cashier' }, { name: 'Stock' }])
  client.setQueryData(['admin', 'users'], users)
  client.setQueryData(['admin', 'permissions'], [] as Permission[])
  client.setQueryData(['admin', 'doctypes'], [])
  render(<QueryClientProvider client={client}><AdminPermissionsPage /></QueryClientProvider>)
}

beforeEach(() => {
  vi.mocked(updateUser).mockReset()
  vi.mocked(updateUser).mockResolvedValue(person('x', []))
  useAuthStore.setState({ user: { name: 'me', email: 'me@duka.co.ke', full_name: 'Owner', roles: ['Administrator'] } })
})
afterEach(() => { cleanup(); useAuthStore.setState({ user: null }) })

describe('Access members', () => {
  it('lists the members of an expanded role with a remove control for each', () => {
    renderPage()
    fireEvent.click(screen.getByRole('button', { name: /^Cashier/ }))
    const group = screen.getByRole('group', { name: 'Members of Cashier' })
    expect(within(group).getByText('Members (2)')).toBeTruthy()
    expect(within(group).getByText('Person a')).toBeTruthy()
    expect(within(group).getByRole('button', { name: 'Remove Person a from Cashier' })).toBeTruthy()
    expect(within(group).queryByText('Person c')).toBeNull()
  })

  it('remove member keeps their other roles', async () => {
    renderPage()
    fireEvent.click(screen.getByRole('button', { name: /^Cashier/ }))
    fireEvent.click(screen.getByRole('button', { name: 'Remove Person b from Cashier' }))
    await waitFor(() => expect(updateUser).toHaveBeenCalledWith('b', { roles: ['Stock'] }))
  })

  it('add people lists only non-members and adds the picked ones with their roles kept', async () => {
    renderPage()
    fireEvent.click(screen.getByRole('button', { name: /^Cashier/ }))
    fireEvent.click(screen.getByRole('button', { name: 'Add people to Cashier' }))
    const dialog = screen.getByRole('dialog', { name: 'Add people to Cashier' })
    expect(within(dialog).queryByRole('checkbox', { name: 'Person a' })).toBeNull()
    expect(within(dialog).getByRole('checkbox', { name: 'Person c' })).toBeTruthy()
    fireEvent.click(within(dialog).getByRole('checkbox', { name: 'Person c' }))
    fireEvent.click(within(dialog).getByRole('button', { name: 'Add 1' }))
    await waitFor(() => expect(updateUser).toHaveBeenCalledWith('c', { roles: ['Stock', 'Cashier'] }))
  })

  it('Administrator shows its members read-only, with no add or remove', () => {
    renderPage()
    fireEvent.click(screen.getByRole('button', { name: /^Administrator/ }))
    const group = screen.getByRole('group', { name: 'Members of Administrator' })
    expect(within(group).getByText('Person me')).toBeTruthy()
    expect(within(group).queryByRole('button', { name: /Remove/ })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Add people to Administrator' })).toBeNull()
  })
})
