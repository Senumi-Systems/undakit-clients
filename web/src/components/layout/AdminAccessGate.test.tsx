// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { AdminAccessGate } from './AdminAccessGate'
import { navigationQueryKey } from '@/lib/api/system'
import { navigationFor } from './insights-fixtures'

const state = vi.hoisted(() => ({ navigation: vi.fn() }))
vi.mock('@/lib/api/system', async (original) => ({ ...await original<typeof import('@/lib/api/system')>(), fetchNavigation: state.navigation }))

afterEach(() => { cleanup(); vi.resetAllMocks() })

function mount(pathname: string, admin: string[] | 'loading') {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  if (admin === 'loading') state.navigation.mockReturnValue(new Promise(() => undefined))
  else client.setQueryData(navigationQueryKey(), navigationFor(admin))
  render(<QueryClientProvider client={client}><AdminAccessGate pathname={pathname}><p>admin content</p></AdminAccessGate></QueryClientProvider>)
}

describe('AdminAccessGate', () => {
  it.each([
    ['Cashier opening Team', '/workspace/admin/users', [] as string[]],
    ['Cashier opening Settings', '/workspace/settings', []],
    ['Cashier opening the unrouted settings/team path', '/workspace/settings/team', []],
  ])('%s sees an access message, not the page', (_name, pathname, admin) => {
    mount(pathname, admin)
    expect(screen.getByRole('heading', { name: /don.t have access/i })).toBeTruthy()
    expect(screen.queryByText('admin content')).toBeNull()
    expect(screen.queryByText(/not found/i)).toBeNull()
  })

  it.each([
    ['Administrator opening Team', '/workspace/admin/users', ['users', 'doctypes']],
    ['Administrator opening Settings', '/workspace/settings', ['doctypes']],
    ['Cashier opening a record list', '/workspace/sale', []],
    ['Cashier opening Templates (open to every actor)', '/workspace/admin/marketplace', []],
  ])('%s sees the page', (_name, pathname, admin) => {
    mount(pathname, admin)
    expect(screen.getByText('admin content')).toBeTruthy()
    expect(screen.queryByText(/don.t have access/i)).toBeNull()
  })

  it('shows neither the page nor the denial while navigation is still loading', async () => {
    mount('/workspace/admin/users', 'loading')
    await waitFor(() => expect(state.navigation).toHaveBeenCalled())
    expect(screen.queryByText('admin content')).toBeNull()
    expect(screen.queryByText(/don.t have access/i)).toBeNull()
    expect(screen.getByRole('status')).toBeTruthy()
  })
})
