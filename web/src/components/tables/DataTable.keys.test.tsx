// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import type { Document, Field } from '@/types/undakit'
import { DataTable } from './DataTable'

vi.mock('@/lib/site-settings', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/site-settings')>()),
  useSiteSettings: () => ({ data: { currency: 'KES' } }),
}))

const field = (fieldname: string, label: string): Field => ({ fieldname, label, fieldtype: 'Data' }) as Field
const docs = [{ name: 'SALE-1', register: 'REGI-1' }] as unknown as Document[]

function show(columns: Field[]) {
  render(
    <QueryClientProvider client={new QueryClient()}>
      <DataTable columns={columns} data={docs} total={1} page={1} totalPages={1} sorting={null} onSortingChange={() => undefined}
        onPageChange={() => undefined} onRowClick={() => undefined} isEmpty={false} isFetching={false} isError={false} onRetry={() => undefined} />
    </QueryClientProvider>,
  )
}

describe('record table columns', () => {
  afterEach(() => { cleanup(); vi.restoreAllMocks() })

  it.each([
    ['a query column that is also the record name', [field('name', 'Name'), field('register', 'Register')]],
    ['no name column', [field('register', 'Register')]],
    ['the same column listed twice', [field('register', 'Register'), field('register', 'Register')]],
  ])('renders each column once and warns about no duplicate keys for %s', (_name, columns) => {
    const errors = vi.spyOn(console, 'error').mockImplementation(() => undefined)
    show(columns)
    expect(errors.mock.calls.filter((call) => String(call[0]).includes('same key'))).toEqual([])
    expect(screen.getAllByRole('columnheader').map((header) => header.textContent?.trim())).toEqual(['Name', 'Register'])
  })
})
