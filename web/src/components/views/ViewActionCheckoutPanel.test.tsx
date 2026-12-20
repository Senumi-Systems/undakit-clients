// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { resetCartMemory } from '@/lib/cart-store'
import { ViewActionCheckoutPanel } from './ViewActionCheckoutPanel'
import type { RegisteredComponentConfig } from './registry'

const h = vi.hoisted(() => ({ fetchList: vi.fn() }))

vi.mock('@/lib/api/resources', () => ({ fetchList: h.fetchList }))
vi.mock('@/lib/site-settings', async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  useSiteSettings: () => ({ data: { currency: 'KES', currency_precision: 0 } }),
}))
vi.mock('@/lib/auth-store', () => ({ useAuthStore: () => ({ user: { name: 'cashier@example.com' } }) }))

const config = {
  id: 'payment', type: 'payment_panel', version: 1, region: 'side', position: 0,
  bindings: { register: 'literal:REG-001', methods: 'literal:cash' },
  actions: [
    {
      id: 'open_till', type: 'create_record',
      config: {
        label: 'Till session', button_label: 'Open till', target_doctype: 'Till Session', context_field: 'till_session',
        inputs: [{ field: 'opening_cash', label: 'Opening cash', fieldtype: 'Currency', default: 0 }],
        fields: { reference: '$generated', register_code: '$binding.register', opened_at: '$now', opened_by: '$actor', opening_cash: '$input.opening_cash', expected_cash: '$input.opening_cash', status: 'Open' },
      },
    },
    {
      id: 'complete_sale', type: 'create_transaction',
      config: { required_related_status: [{ doctype: 'Till Session', record_field: 'till_session', status_field: 'status', equals: 'Open' }] },
    },
  ],
} as unknown as RegisteredComponentConfig

function renderPanel() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(
    <QueryClientProvider client={client}>
      <ViewActionCheckoutPanel config={config} onAction={vi.fn()} />
    </QueryClientProvider>,
  )
}

describe('ViewActionCheckoutPanel prerequisites', () => {
  beforeEach(() => {
    localStorage.clear()
    sessionStorage.clear()
    resetCartMemory()
    h.fetchList.mockReset()
  })
  afterEach(() => { cleanup() })

  it('is ready without offering to open a till when a matching Open record exists', async () => {
    h.fetchList.mockResolvedValue({ data: [{ name: 'TS-9' }], meta: { doctype: 'Till Session', total: 1 } })
    renderPanel()

    // Before the lookup settles, creation is not offered either.
    expect(screen.queryByRole('button', { name: 'Open till' })).toBeNull()
    expect(await screen.findByText('Workflow setup complete')).toBeTruthy()
    expect(screen.getByText('Till session: TS-9')).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Open till' })).toBeNull()
    expect(h.fetchList).toHaveBeenCalledWith('Till Session', {
      limit: 1,
      order_by: 'creation DESC',
      filters: JSON.stringify([['register_code', '=', 'REG-001'], ['opened_by', '=', 'cashier@example.com'], ['status', '=', 'Open']]),
    })
  })

  it('still offers to open a till when no matching record exists', async () => {
    h.fetchList.mockResolvedValue({ data: [], meta: { doctype: 'Till Session', total: 0 } })
    renderPanel()

    expect(await screen.findByRole('button', { name: 'Open till' })).toBeTruthy()
    expect(screen.getByText('Workflow setup required')).toBeTruthy()
    expect(screen.getByText('Till session: Not configured')).toBeTruthy()
  })
})
