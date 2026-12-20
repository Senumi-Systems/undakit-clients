// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { afterEach, describe, expect, it } from 'vitest'
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import AdminPermissionsPage from './permissions'
import { doctypesQueryKey, type Permission } from '@/lib/api/system'

const none = { read: false, write: false, create: false, delete: false, submit: false, cancel: false, amend: false, export: false, import: false, report: false, if_owner: false }
const rule = (role: string, doctype: string, on: Partial<Permission> = {}): Permission => ({ ...none, role, doctype, ...on })

function renderPage(roles: { name: string }[], permissions: Permission[]) {
  const client = new QueryClient({ defaultOptions: { queries: { staleTime: Infinity, retry: false } } })
  client.setQueryData(['admin', 'roles'], roles)
  client.setQueryData(['admin', 'users'], [])
  client.setQueryData(['admin', 'config-head-snapshot'], { version_id: 'active-1', status: 'Active', snapshot: {} })
  client.setQueryData(['admin', 'permissions'], permissions)
  client.setQueryData(doctypesQueryKey(), [
    { name: 'Item', module: 'Stock' },
    { name: 'Invoice', module: 'Billing', module_owner_id: 'billing.core', module_access: 'published', module_ownership_mode: 'commands_only' },
  ])
  return render(<QueryClientProvider client={client}><AdminPermissionsPage /></QueryClientProvider>)
}

// Many rules per role, as when several packs each contribute rows for the same roles.
const permissions = [
  rule('Owner', 'Item', { read: true, write: true, if_owner: true }),
  rule('Owner', 'Invoice', { read: true }),
  rule('Owner', 'module.billing.core.operation.void_invoice', { write: true }),
  rule('Cashier', 'Item', { read: true }),
]
const roles = [{ name: 'Administrator' }, { name: 'Cashier' }, { name: 'Owner' }, { name: 'Owner' }]

afterEach(cleanup)

describe('Access tab', () => {
  it('shows one collapsed card per role with a plain-language summary', () => {
    renderPage(roles, permissions)
    for (const name of ['Administrator', 'Cashier', 'Owner']) {
      expect(screen.getAllByRole('button', { name: new RegExp(`^${name}`) })).toHaveLength(1)
    }
    expect(screen.getByRole('button', { name: /^Owner/ }).getAttribute('aria-expanded')).toBe('false')
    expect(screen.getByText('Can view 2 tables, change 1 and run 1 operation or query.')).toBeTruthy()
    expect(document.querySelector('table')).toBeNull()
  })

  it('lists a role that only appears in rules once', () => {
    renderPage([{ name: 'Cashier' }], [...permissions, rule('Legacy', 'Item', { read: true }), rule('Legacy', 'Invoice', { read: true })])
    expect(screen.getAllByRole('button', { name: /^Legacy/ })).toHaveLength(1)
  })

  it('protects Administrator: built-in note, no add-rule or delete control', () => {
    renderPage(roles, permissions)
    expect(screen.getByText('Full access to every table. Built in, cannot be changed or removed.')).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Delete role Administrator' })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Add rule for Administrator' })).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: /^Administrator/ }))
    expect(screen.queryByRole('button', { name: 'Add rule for Administrator' })).toBeNull()
    expect(screen.queryByRole('button', { name: /^Delete role/ })).toBeNull()
  })

  it('puts the add-role action in the page header, not in the list', () => {
    renderPage(roles, permissions)
    fireEvent.click(screen.getByRole('button', { name: /Add role/ }))
    expect(screen.getByLabelText('Role name (required)')).toBeTruthy()
    expect(screen.getAllByRole('button', { name: /Add role/ })).toHaveLength(1)
  })

  it('toggles a role with aria-expanded and shows add-rule and delete only when expanded', () => {
    renderPage(roles, permissions)
    const toggle = screen.getByRole('button', { name: /^Cashier/ })
    expect(toggle.getAttribute('aria-expanded')).toBe('false')
    expect(screen.queryByRole('button', { name: 'Add rule for Cashier' })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Delete role Cashier' })).toBeNull()
    fireEvent.click(toggle)
    expect(toggle.getAttribute('aria-expanded')).toBe('true')
    expect(screen.getByRole('button', { name: 'Add rule for Cashier' }).textContent).toContain('Add rule')
    expect(screen.getByRole('button', { name: 'Delete role Cashier' }).textContent).toContain('Delete role')
    fireEvent.click(toggle)
    expect(toggle.getAttribute('aria-expanded')).toBe('false')
    expect(screen.queryByRole('button', { name: 'Delete role Cashier' })).toBeNull()
  })

  it('expands a role into rules grouped by module with readable labels and chips', () => {
    renderPage(roles, permissions)
    fireEvent.click(screen.getByRole('button', { name: /^Owner/ }))
    expect(screen.getAllByRole('heading', { level: 3 }).map((h) => h.textContent)).toEqual(['Billing', 'Stock'])
    expect(screen.getByText('Void invoice')).toBeTruthy()
    expect(screen.queryByText(/module\.billing/i)).toBeNull()
    const item = screen.getByText('Item').closest('li') as HTMLElement
    expect(within(item).getByText('Read')).toBeTruthy()
    expect(within(item).getByText('Write')).toBeTruthy()
    expect(within(item).getByText('Own records only')).toBeTruthy()
    const op = screen.getByText('Void invoice').closest('li') as HTMLElement
    expect(within(op).getByText('Operation')).toBeTruthy()
    expect(within(op).getByText('Run')).toBeTruthy()
  })

  it('shows owner-controlled tables as changed through operations, without Edit', () => {
    renderPage(roles, permissions)
    fireEvent.click(screen.getByRole('button', { name: /^Owner/ }))
    const invoice = screen.getByText('Invoice').closest('li') as HTMLElement
    expect(within(invoice).getByText('Changed through operations')).toBeTruthy()
    expect(within(invoice).queryByRole('button', { name: /^Edit/ })).toBeNull()
    expect(within(invoice).getByRole('button', { name: /^Remove/ })).toBeTruthy()
    const item = screen.getByText('Item').closest('li') as HTMLElement
    expect(within(item).getByRole('button', { name: 'Edit Owner on Item' })).toBeTruthy()
  })

  it('edits a rule in a dialog and keeps Save disabled until role and table are set', () => {
    renderPage(roles, permissions)
    fireEvent.click(screen.getByRole('button', { name: /^Cashier/ }))
    fireEvent.click(screen.getByRole('button', { name: 'Add rule for Cashier' }))
    const dialog = screen.getByRole('dialog')
    expect(within(dialog).getByRole('button', { name: /Save/ }).hasAttribute('disabled')).toBe(true)
    expect(within(dialog).getAllByRole('switch')).toHaveLength(11)
  })

  it('opens an existing rule in the dialog with its actions switched on', () => {
    renderPage(roles, permissions)
    fireEvent.click(screen.getByRole('button', { name: /^Owner/ }))
    fireEvent.click(screen.getByRole('button', { name: 'Edit Owner on Item' }))
    const dialog = screen.getByRole('dialog')
    expect(within(dialog).getByRole('button', { name: /Save/ }).hasAttribute('disabled')).toBe(false)
    expect(within(dialog).getAllByRole('switch').filter((s) => s.getAttribute('aria-checked') === 'true')).toHaveLength(3)
  })

  it('searches rules: matching roles expand, others hide, and an empty state shows', () => {
    renderPage(roles, permissions)
    const search = screen.getByRole('searchbox', { name: /search/i })
    fireEvent.change(search, { target: { value: 'void' } })
    expect(screen.getByText('Void invoice')).toBeTruthy()
    expect(screen.queryByText('Item')).toBeNull()
    expect(screen.queryByRole('button', { name: /^Cashier/ })).toBeNull()
    expect(screen.getByRole('button', { name: /^Owner/ }).getAttribute('aria-expanded')).toBe('true')
    fireEvent.change(search, { target: { value: 'zzz' } })
    expect(screen.getByText('Nothing matches your search')).toBeTruthy()
  })

  it('puts delete-role in the expanded footer of each card except Administrator and lists roles only once', () => {
    renderPage(roles, permissions)
    expect(screen.queryByRole('list', { name: 'Existing workspace roles' })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Delete role Administrator' })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Delete role Cashier' })).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: /^Cashier/ }))
    expect(screen.getAllByRole('button', { name: 'Delete role Cashier' })).toHaveLength(1)
  })

  it('uses 48px touch targets under coarse pointers for footer actions, search and Add role', () => {
    renderPage(roles, permissions)
    fireEvent.click(screen.getByRole('button', { name: /^Cashier/ }))
    for (const el of [screen.getByRole('button', { name: 'Add rule for Cashier' }), screen.getByRole('button', { name: 'Delete role Cashier' }), screen.getByRole('searchbox'), screen.getByRole('button', { name: /Add role/ })]) {
      expect(el.className).toMatch(/pointer-coarse:h-12/)
    }
  })
})
