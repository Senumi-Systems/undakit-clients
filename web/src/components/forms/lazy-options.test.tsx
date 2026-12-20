// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import type { ReactNode } from 'react'
import { makeField } from '@/lib/published-form'
import { fetchDocument, fetchList } from '@/lib/api/resources'
import { fetchUserDirectory, fetchUserDirectoryByNames } from '@/lib/api/system'
import { LinkField } from './LinkField'
import { FieldRenderer } from './FieldRenderer'

vi.mock('@/lib/api/resources', () => ({
  fetchList: vi.fn().mockResolvedValue({ data: [{ name: 'CUST-1', customer_name: 'Amina' }], meta: { total: 1 } }),
  fetchDocument: vi.fn().mockResolvedValue({ name: 'CUST-9', customer_name: 'Baraka' }),
}))
vi.mock('@/lib/api/system', async (importOriginal) => ({
  ...await importOriginal<Record<string, unknown>>(),
  fetchDoctypeSchema: vi.fn().mockResolvedValue({ doctype: { name: 'Customer', title_field: 'customer_name', fields: [] }, permissions: {} }),
  fetchUserDirectory: vi.fn().mockResolvedValue([{ name: 'u1', full_name: 'Wanjiru', email: 'w@example.com' }]),
  fetchUserDirectoryByNames: vi.fn().mockResolvedValue([{ name: 'u1', full_name: 'Wanjiru', email: 'w@example.com' }]),
}))
vi.mock('@/lib/site-settings', async (importOriginal) => ({
  ...await importOriginal<Record<string, unknown>>(),
  useSiteSettings: () => ({ data: { currency: 'KES' } }),
}))

const customer = makeField('customer', 'Link', { label: 'Customer', options: 'Customer' })
const owner = makeField('owner_user', 'User', { label: 'Owner' })

function wrap(children: ReactNode) {
  return <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>{children}</QueryClientProvider>
}

beforeEach(() => vi.clearAllMocks())
afterEach(cleanup)

describe('an empty new form loads no option lists', () => {
  it('reads a link field list only once the field opens', async () => {
    render(wrap(<LinkField field={customer} value="" onChange={() => undefined} disabled={false} catalog={null} />))
    await new Promise((resolve) => setTimeout(resolve, 20))
    expect(fetchList).not.toHaveBeenCalled()
    fireEvent.focus(screen.getByRole('combobox'))
    await waitFor(() => { expect(fetchList).toHaveBeenCalledTimes(1) })
  })

  it('keeps typed search working', async () => {
    render(wrap(<LinkField field={customer} value="" onChange={() => undefined} disabled={false} catalog={null} />))
    fireEvent.change(screen.getByRole('combobox'), { target: { value: 'ami' } })
    await waitFor(() => { expect(fetchList).toHaveBeenCalledWith('Customer', expect.objectContaining({ search: 'ami' })) })
  })

  it('reads only the title of a set link value', async () => {
    render(wrap(<LinkField field={customer} value="CUST-9" onChange={() => undefined} disabled={false} catalog={null} />))
    await waitFor(() => { expect(screen.getByRole<HTMLInputElement>('combobox').value).toBe('Baraka — CUST-9') })
    expect(fetchDocument).toHaveBeenCalledWith('Customer', 'CUST-9')
    expect(fetchList).not.toHaveBeenCalled()
  })

  it('reads the user list only once a user field opens', async () => {
    render(wrap(<FieldRenderer field={owner} value="" onChange={() => undefined} disabled={false} />))
    await new Promise((resolve) => setTimeout(resolve, 20))
    expect(fetchUserDirectory).not.toHaveBeenCalled()
    fireEvent.focus(screen.getByRole('combobox'))
    await waitFor(() => { expect(fetchUserDirectory).toHaveBeenCalledWith({ search: undefined, limit: 25 }) })
  })

  it('reads only the held user of a closed user field', async () => {
    render(wrap(<FieldRenderer field={owner} value="u1" onChange={() => undefined} disabled={false} />))
    await waitFor(() => { expect(screen.getByRole<HTMLInputElement>('combobox').value).toBe('Wanjiru') })
    expect(fetchUserDirectoryByNames).toHaveBeenCalledTimes(1)
    expect(fetchUserDirectoryByNames).toHaveBeenCalledWith(['u1'])
  })
})
