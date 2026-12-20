// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest'
import { createElement, type ReactNode } from 'react'
import { renderHook, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { recordCurrencyCode, useTenantCurrencyDefault } from './record-currency'

const api = vi.hoisted(() => ({ fetchList: vi.fn() }))
vi.mock('./api/resources', () => ({ fetchList: api.fetchList }))

const codes = new Map([['CUR-1', 'USD'], ['CUR-2', 'TZS']])

describe('recordCurrencyCode', () => {
  it('uses the site currency when the record has none', () => {
    expect(recordCurrencyCode('total', {}, codes, 'KES')).toBe('KES')
    expect(recordCurrencyCode('total', { currency: '' }, codes, 'KES')).toBe('KES')
  })
  it('uses the record currency when one is chosen', () => {
    expect(recordCurrencyCode('total', { currency: 'CUR-1' }, codes, 'KES')).toBe('USD')
  })
  it('keeps base_ fields in the site currency', () => {
    expect(recordCurrencyCode('base_total', { currency: 'CUR-1' }, codes, 'KES')).toBe('KES')
  })
  it('falls back to the site currency while the code is unknown', () => {
    expect(recordCurrencyCode('total', { currency: 'CUR-9' }, codes, 'KES')).toBe('KES')
  })
})

describe('useTenantCurrencyDefault', () => {
  function wrapper({ children }: { children: ReactNode }) {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    return createElement(QueryClientProvider, { client }, children)
  }

  it.each([
    ['a Currency record of that code exists', [{ name: 'KES', code: 'KES' }], 'KES'],
    ['no Currency record of that code exists', [{ name: 'USD', code: 'USD' }], undefined],
    ['the Currency list is empty', [], undefined],
  ])('prefills only when %s', async (_name, rows, want) => {
    api.fetchList.mockResolvedValue({ data: rows, meta: { doctype: 'Currency', total: rows.length } })
    const { result } = renderHook(() => useTenantCurrencyDefault('KES'), { wrapper })
    expect(result.current.pending).toBe(true)
    await waitFor(() => { expect(result.current.pending).toBe(false) })
    expect(result.current.code).toBe(want)
  })

  it('does not look up anything without a tenant currency', () => {
    api.fetchList.mockClear()
    const { result } = renderHook(() => useTenantCurrencyDefault(undefined), { wrapper })
    expect(result.current).toEqual({ code: undefined, pending: false })
    expect(api.fetchList).not.toHaveBeenCalled()
  })
})
