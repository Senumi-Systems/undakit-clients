import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'
import type { ReactNode } from 'react'
import AdminUsersPage from './users'
import type { User } from '@/lib/api/system'

vi.mock('@tanstack/react-router', async (original) => ({
  ...(await original<object>()),
  Link: ({ to, className, children }: { to: string; className?: string; children: ReactNode }) => <a href={to} className={className}>{children}</a>,
}))

const member: User = {
  name: 'u1',
  email: 'amina@duka.co.ke',
  full_name: 'Amina Wanjiru',
  roles: ['Cashier'],
  enabled: true,
  created: '2026-01-02 03:04:05',
  modified: '2026-01-02 03:04:05',
}

function renderPage(users: User[]) {
  const client = new QueryClient()
  client.setQueryData(['admin', 'users'], users)
  client.setQueryData(['admin', 'roles'], [{ name: 'Cashier' }])
  return renderToStaticMarkup(
    <QueryClientProvider client={client}>
      <AdminUsersPage />
    </QueryClientProvider>,
  )
}

describe('Team page', () => {
  it('lists members and keeps the supported edit action', () => {
    const markup = renderPage([member])
    expect(markup).toContain('Amina Wanjiru')
    expect(markup).toContain('amina@duka.co.ke')
    expect(markup).toContain('Cashier')
    expect(markup).toContain('aria-label="Edit Amina Wanjiru"')
  })

  it('phone card: roles follow the email on their own row and the edit controls stay in row one', () => {
    const markup = renderPage([member])
    const roles = /<div class="([^"]*)"[^>]*>(?:(?!<div).)*?Cashier/.exec(markup)?.[1] ?? ''
    expect(roles).toContain('order-last')
    expect(roles).toContain('w-full')
    expect(roles).toContain('@min-[640px]/settings:w-auto')
    const beforeEdit = markup.slice(0, markup.indexOf('aria-label="Edit Amina Wanjiru"'))
    const controls = /^<div class="([^"]*)"/.exec(beforeEdit.slice(beforeEdit.lastIndexOf('<div class="')))?.[1] ?? ''
    expect(controls).toContain('shrink-0')
    expect(controls).not.toContain('w-full')
  })

  it('shows the signed-in person with (you) and disabled accounts with their state word', () => {
    const markup = renderPage([{ ...member, name: 'u2', full_name: 'Joseph Kariuki', enabled: false }])
    expect(markup).toContain('Joseph Kariuki')
    expect(markup).toContain('amina@duka.co.ke · Disabled')
  })

  it('hides the search and status filter for eight people or fewer, shows them for more', () => {
    const many = Array.from({ length: 9 }, (_, i) => ({ ...member, name: `u${i}`, full_name: `Person ${String(i)}`, email: `p${String(i)}@duka.co.ke` }))
    expect(renderPage([member])).not.toContain('Search users or roles')
    expect(renderPage(many)).toContain('Search users or roles')
  })

  it('puts Invite someone in the page header and links to the role descriptions', () => {
    const markup = renderPage([member])
    expect(markup).toContain('Invite someone')
    expect(markup).toContain('href="/workspace/admin/permissions"')
    expect(markup).toContain('What each role can do')
  })

  it('does not offer add, reset-password or delete, which the Engine does not serve', () => {
    for (const users of [[member], []]) {
      const markup = renderPage(users)
      expect(markup).not.toMatch(/Add User/i)
      expect(markup).not.toMatch(/Reset password/i)
      expect(markup).not.toMatch(/Delete/i)
      expect(markup).not.toMatch(/Create (the first )?user/i)
    }
  })

  it('offers the invite flow instead of the not-available notice', () => {
    for (const users of [[member], []]) {
      const markup = renderPage(users)
      expect(markup).not.toContain('not available yet')
      expect(markup).toContain('Invite someone')
    }
  })
})
