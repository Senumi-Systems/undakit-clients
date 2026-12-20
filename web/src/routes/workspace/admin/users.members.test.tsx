// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { ReactNode } from 'react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, render, screen } from '@testing-library/react'
import AdminUsersPage from './users'
import { useAuthStore } from '@/lib/auth-store'
import type { User } from '@/lib/api/system'

vi.mock('@tanstack/react-router', async (original) => ({
  ...(await original<object>()),
  Link: ({ to, className, children }: { to: string; className?: string; children: ReactNode }) => <a href={to} className={className}>{children}</a>,
}))

vi.mock('@/lib/api/system', async (original) => ({ ...(await original<object>()), fetchRoles: async () => [{ name: 'Cashier' }], fetchApplicationCatalog: async () => ({ business_scope: { kind: 'tenant', tenant_id: 'site-1' } }) }))

const user = (name: string, full_name: string): User => ({ name, email: `${name}@duka.co.ke`, full_name, roles: ['Cashier'], enabled: true, created: '', modified: '' })

afterEach(() => { cleanup(); useAuthStore.setState({ user: null }) })

describe('Team page member actions', () => {
  it('shows actions for other members but none on your own row', () => {
    useAuthStore.setState({ user: { name: 'me', email: 'me@duka.co.ke', full_name: 'Owner Person', roles: ['Administrator'] } })
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    client.setQueryData(['admin', 'users'], [user('u1', 'Amina Wanjiru'), user('me', 'Owner Person')])
    render(<QueryClientProvider client={client}><AdminUsersPage /></QueryClientProvider>)
    expect(screen.getAllByRole('button', { name: 'Actions for Amina Wanjiru' }).length).toBeGreaterThan(0)
    expect(screen.queryByRole('button', { name: 'Actions for Owner Person' })).toBeNull()
    expect(screen.getAllByText('(you)').length).toBeGreaterThan(0)
  })
})
