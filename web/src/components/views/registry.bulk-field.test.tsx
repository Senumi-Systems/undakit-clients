// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { makeField } from '@/lib/published-form'
import { updateDocument } from '@/lib/api/resources'
import { api } from '@/lib/api/client'
import { toast } from '@/components/ui/toast'
import type { Field } from '@/types/undakit'
import { resolveComponentEntry } from './registry'
import { useAuthStore } from '@/lib/auth-store'

vi.mock('@/lib/api/client', () => ({ api: { get: vi.fn().mockResolvedValue({ data: [] }), post: vi.fn(), forBusinessScope: vi.fn() } }))
vi.mock('@/lib/api/resources', async (original) => ({ ...await original<typeof import('@/lib/api/resources')>(), updateDocument: vi.fn() }))

const FIELDS: Field[] = [
  makeField('register_name', 'Data', { label: 'Register Name' }),
  makeField('group', 'Select', { label: 'Group', options: 'Retail\nWholesale\nStaff' }),
  makeField('status', 'Data', { label: 'Status' }),
]
const ROWS = [
  { name: 'REG-1', register_name: 'Front', group: 'Retail', status: 'Draft', _version: '1' },
  { name: 'REG-2', register_name: 'Back', group: 'Wholesale', status: 'Draft', _version: '1' },
]
const WORKFLOW = {
  state_field: 'status',
  states: [{ state: 'Draft', doc_status: 0, allow_edit: 'all', style: 'default' }, { state: 'Submitted', doc_status: 0, allow_edit: 'all', style: 'info' }, { state: 'Paid', doc_status: 1, allow_edit: 'none', style: 'success' }],
  transitions: [
    { action: 'Submit', from: 'Draft', to: 'Submitted', allowed: 'all' },
    { action: 'Record payment', from: 'Submitted', to: 'Paid', allowed: 'owner' },
  ],
}

function renderTable({ workflow, columns = ['register_name', 'group', 'status'], fields = FIELDS }: { workflow?: typeof WORKFLOW; columns?: string[]; fields?: Field[] } = {}) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  client.setQueryData(['doctype', 'Register'], { doctype: { name: 'Register', title_field: 'register_name', fields }, permissions: { create: true, write: true, delete: true }, workflow })
  client.setQueryData(['site-settings'], { currency: 'KES', currency_precision: 2 })
  const Table = resolveComponentEntry('record_table')!.component
  render(<QueryClientProvider client={client}>
    <Table
      config={{ id: 't', type: 'record_table', region: 'main', position: 0, label: 'Registers', source_doctype: 'Register', desktop_columns: columns }}
      data={{ data: ROWS, meta: { total: 2, limit: 10, page: 1 } }}
      searchValue=""
      onAction={vi.fn()}
    />
  </QueryClientProvider>)
}

async function selectAllRows() {
  fireEvent.click((await screen.findAllByRole('checkbox', { name: 'Select Front' }))[0])
  fireEvent.click(screen.getAllByRole('checkbox', { name: 'Select Back' })[0])
  return screen.getByRole('toolbar', { name: 'Selected rows' })
}

afterEach(() => { cleanup(); vi.clearAllMocks(); useAuthStore.setState({ user: null }) })

function signInWithRoles(roles: string[]) {
  useAuthStore.setState({ user: { name: 'u', email: 'u@example.test', full_name: 'User', roles } })
}

const ROLE_WORKFLOW = {
  state_field: 'status',
  states: [{ state: 'Draft', doc_status: 0, allow_edit: 'all', style: 'default' }, { state: 'Approved', doc_status: 0, allow_edit: 'all', style: 'success' }, { state: 'Rejected', doc_status: 0, allow_edit: 'all', style: 'danger' }],
  transitions: [
    { action: 'Approve', from: 'Draft', to: 'Approved', allowed: 'Manager' },
    { action: 'Reject', from: 'Draft', to: 'Rejected', allowed: 'Manager', condition: 'total > 0' },
  ],
}

describe('bulk status moves by role', () => {
  it.each([
    ['a role the user holds unlocks its unconditional transition', ['Manager'], ['Mark approved']],
    ['a role the user lacks offers nothing', ['Clerk'], []],
    ['no signed-in user offers nothing', undefined, []],
  ])('%s', async (_name, roles, items) => {
    if (roles) signInWithRoles(roles)
    renderTable({ workflow: ROLE_WORKFLOW })
    const toolbar = await selectAllRows()
    if (items.length === 0) {
      expect(within(toolbar).queryByRole('button', { name: /^Change status/u })).toBeNull()
      return
    }
    fireEvent.click(within(toolbar).getByRole('button', { name: 'Change status' }))
    const menu = screen.getByRole('menu', { name: 'Change status' })
    expect(within(menu).getAllByRole('menuitem').map((item) => item.textContent)).toEqual(items)
  })

  it('keeps skipping a role-allowed transition that has a condition', async () => {
    signInWithRoles(['Manager'])
    renderTable({ workflow: { ...ROLE_WORKFLOW, transitions: [ROLE_WORKFLOW.transitions[1]] } })
    const toolbar = await selectAllRows()
    expect(within(toolbar).queryByRole('button', { name: /^Change status/u })).toBeNull()
  })
})

describe('bulk field update', () => {
  it.each([
    ['a workflow offers only the states every row can reach', { workflow: WORKFLOW }, 'Change status', ['Mark submitted']],
    ['no workflow: the first editable Select column', {}, 'Change group', ['Move to retail', 'Move to wholesale', 'Move to staff']],
  ])('%s', async (_name, options, label, items) => {
    renderTable(options)
    const toolbar = await selectAllRows()
    fireEvent.click(within(toolbar).getByRole('button', { name: label }))
    const menu = screen.getByRole('menu', { name: label })
    expect(within(menu).getAllByRole('menuitem').map((item) => item.textContent)).toEqual(items)
  })

  it('offers no field button when there is no workflow and no editable Select column', async () => {
    renderTable({ columns: ['register_name', 'status'], fields: FIELDS.filter((field) => field.fieldtype !== 'Select') })
    const toolbar = await selectAllRows()
    expect(within(toolbar).getByRole('button', { name: 'Email selected' })).toBeTruthy()
    expect(within(toolbar).queryByRole('button', { name: /^Change /u })).toBeNull()
  })

  it('updates each row through the save path, then offers Undo in the toast that restores the previous values', async () => {
    vi.mocked(updateDocument).mockResolvedValue({ name: 'x', _version: '2' } as never)
    const showToast = vi.spyOn(toast, 'show')
    renderTable({ workflow: WORKFLOW })
    const toolbar = await selectAllRows()
    fireEvent.click(within(toolbar).getByRole('button', { name: 'Change status' }))
    fireEvent.click(screen.getByRole('menuitem', { name: 'Mark submitted' }))
    await waitFor(() => expect(showToast).toHaveBeenCalledWith(expect.objectContaining({ message: '2 registers moved to Submitted.' })))
    expect(updateDocument).toHaveBeenCalledWith('Register', 'REG-1', { status: 'Submitted', _version: '1' })
    expect(updateDocument).toHaveBeenCalledWith('Register', 'REG-2', { status: 'Submitted', _version: '1' })
    expect(screen.queryByRole('toolbar', { name: 'Selected rows' })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Undo' })).toBeNull()

    const undo = showToast.mock.calls.at(-1)?.[0].undo
    expect(undo).toBeTypeOf('function')
    await act(async () => { undo?.() })
    await waitFor(() => expect(updateDocument).toHaveBeenCalledWith('Register', 'REG-1', { status: 'Draft', _version: '2' }))
    expect(updateDocument).toHaveBeenCalledWith('Register', 'REG-2', { status: 'Draft', _version: '2' })
  })

  it('keeps the failed rows selected and reports the first error', async () => {
    vi.mocked(updateDocument)
      .mockResolvedValueOnce({ name: 'REG-1', _version: '2' } as never)
      .mockRejectedValueOnce(new Error('Record is locked'))
    renderTable({ workflow: WORKFLOW })
    const toolbar = await selectAllRows()
    fireEvent.click(within(toolbar).getByRole('button', { name: 'Change status' }))
    fireEvent.click(screen.getByRole('menuitem', { name: 'Mark submitted' }))
    await waitFor(() => expect(screen.getByText('1 could not be changed. Record is locked')).toBeTruthy())
    expect(screen.getByRole('toolbar', { name: 'Selected rows' }).textContent).toContain('1 selected')
    expect((screen.getAllByRole('checkbox', { name: 'Select Back' })[0] as HTMLInputElement).checked).toBe(true)
    expect((screen.getAllByRole('checkbox', { name: 'Select Front' })[0] as HTMLInputElement).checked).toBe(false)
  })
})

describe('bulk status menu from the v2 workflow capabilities', () => {
  const CAPABILITIES = {
    table: 'Register', state_field: 'status', initial_state: 'Draft', triggers: [], fields: [], actions: [], approval_policies: [],
    transitions: [
      { action: 'Submit', from: 'Draft', to: 'Submitted', allowed: 'Manager, Clerk' },
      { action: 'Record payment', from: 'Submitted', to: 'Paid', allowed: 'Manager' },
    ],
  }

  it('offers the states every selected row can reach by the signed-in roles', async () => {
    signInWithRoles(['Clerk'])
    vi.mocked(api.get).mockImplementation((async (path: string) => (path.startsWith('/api/v2/workflow-capabilities/') ? CAPABILITIES : { data: [] })) as never)
    renderTable({})
    const toolbar = await selectAllRows()
    fireEvent.click(await within(toolbar).findByRole('button', { name: 'Change status' }))
    const menu = screen.getByRole('menu', { name: 'Change status' })
    expect(within(menu).getAllByRole('menuitem').map((item) => item.textContent)).toEqual(['Mark submitted'])
  })

  it('offers no status menu when the capability request is refused', async () => {
    signInWithRoles(['Clerk'])
    vi.mocked(api.get).mockImplementation((async (path: string) => {
      if (path.startsWith('/api/v2/workflow-capabilities/')) throw Object.assign(new Error('forbidden'), { status: 403 })
      return { data: [] }
    }) as never)
    renderTable({ columns: ['register_name', 'status'], fields: FIELDS.filter((field) => field.fieldtype !== 'Select') })
    const toolbar = await selectAllRows()
    await waitFor(() => expect(vi.mocked(api.get).mock.calls.some(([path]) => String(path) === '/api/v2/workflow-capabilities/Register')).toBe(true))
    await act(async () => {})
    expect(within(toolbar).queryByRole('button', { name: /^Change /u })).toBeNull()
  })
})
