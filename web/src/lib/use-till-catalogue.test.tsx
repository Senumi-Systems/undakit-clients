// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { renderHook, waitFor } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import type { ReactNode } from 'react'
import type { QueryResult } from '@/generated/engine-v2'
import { useTillCatalogue } from './use-till-catalogue'
import type { CatalogueRow, CatalogueSnapshot, CatalogueSource, CatalogueStore } from './till-catalogue'

function memoryStore(initial: Record<string, CatalogueSnapshot> = {}): CatalogueStore {
  const data = new Map(Object.entries(initial))
  return {
    get: async (key) => data.get(key),
    put: async (key, snapshot) => { data.set(key, snapshot) },
  }
}

function source(rows: CatalogueRow[] | 'offline'): CatalogueSource {
  return {
    key: 'site|scope|query|{}',
    fetchPage: async () => {
      if (rows === 'offline') throw new Error('offline')
      return { data: rows, next_cursor: undefined } as unknown as QueryResult
    },
  }
}

function wrapper() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return ({ children }: { children: ReactNode }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>
}

describe('useTillCatalogue', () => {
  it.each([
    { name: 'no source yet', src: null, store: {} as Record<string, CatalogueSnapshot>, items: [] },
    { name: 'offline with a stored copy serves the stored copy', src: 'offline' as const, store: { 'site|scope|query|{}': { items: [{ name: 'stored' }], updatedAt: 10 } }, items: [{ name: 'stored' }] },
    { name: 'online refreshes over the stored copy', src: [{ name: 'fresh' }], store: { 'site|scope|query|{}': { items: [{ name: 'stored' }], updatedAt: 10 } }, items: [{ name: 'fresh' }] },
  ])('$name', async ({ src, store, items }) => {
    const { result } = renderHook(() => useTillCatalogue(src === null ? null : source(src), memoryStore(store)), { wrapper: wrapper() })
    await waitFor(() => expect(result.current.refreshing).toBe(false))
    await waitFor(() => expect(result.current.items).toEqual(items))
  })

  it('keeps the stored copy and stops refreshing when the refresh fails', async () => {
    const stored = { items: [{ name: 'stored' }], updatedAt: 10 }
    const { result } = renderHook(() => useTillCatalogue(source('offline'), memoryStore({ 'site|scope|query|{}': stored })), { wrapper: wrapper() })
    await waitFor(() => expect(result.current.items).toEqual(stored.items))
    expect(result.current.updatedAt).toBe(10)
    await waitFor(() => expect(result.current.refreshing).toBe(false))
  })
})
