import { describe, expect, it } from 'vitest'
import type { PageResource } from '@/manifest/schema/page'
import {
  isAllowedActionCommand,
  isAllowedResourceQuery,
  isReservedManifestRoute,
  isSafeBindingPath,
  isSafeManifestRoute,
  manifestRouteToPageSegment,
  normalizeManifestRoute,
  resourcePolicyError,
} from './policy'

describe('manifest runtime policy', () => {
  it('normalizes backend manifest routes without hardcoding the workspace basepath', () => {
    expect(normalizeManifestRoute('pos')).toBe('/pos')
    expect(manifestRouteToPageSegment('/pos')).toBe('pos')
  })

  it('blocks routes that collide with Undakit core namespaces', () => {
    expect(isReservedManifestRoute('/workspace/admin/page-manifests')).toBe(true)
    expect(isReservedManifestRoute('/pos')).toBe(false)
    expect(isSafeManifestRoute('/pos')).toBe(true)
    expect(isSafeManifestRoute('/service-requests/new')).toBe(true)
    expect(isSafeManifestRoute('/service-requests/review')).toBe(false)
    expect(isSafeManifestRoute('/pos?debug=true')).toBe(false)
  })

  it('allowlists runtime resource queries and action commands', () => {
    expect(isAllowedResourceQuery('document.list')).toBe(true)
    expect(isAllowedResourceQuery('published.query')).toBe(true)
    expect(isAllowedResourceQuery('sql.raw')).toBe(false)
    expect(isAllowedResourceQuery('analytics.insights')).toBe(false)
    expect(isAllowedActionCommand('document.create')).toBe(true)
    expect(isAllowedActionCommand('javascript.eval')).toBe(false)
  })

  it('refuses the retired analytics.insights resource with the unsupported-query error', () => {
    expect(resourcePolicyError({ id: 'insights', query: 'analytics.insights', params: { doctype: 'Sales Order' } } as PageResource)).toBe('Unsupported resource query analytics.insights.')
  })

  it('requires an exact published query identity and object input', () => {
    expect(resourcePolicyError({ id: 'orders', query: 'published.query', params: { owner_module_id: 'sales', query_name: 'orders.list', input: {} } })).toBeNull()
    expect(resourcePolicyError({ id: 'orders', query: 'published.query', params: { query_name: 'orders.list', input: {} } })).toMatch(/owner_module_id/)
  })

  it('treats a missing published query input as {} and still validates it when present', () => {
    const params = { owner_module_id: 'sales', query_name: 'orders.list' }
    const check = (extra: Record<string, unknown>) => resourcePolicyError({ id: 'orders', query: 'published.query', params: { ...params, ...extra } })
    expect(check({})).toBeNull()
    expect(check({ input: {} })).toBeNull()
    expect(check({ input: { term: 'tea' } })).toBeNull()
    expect(check({ input: 'term' })).toMatch(/object params\.input/)
    expect(check({ input: ['term'] })).toMatch(/object params\.input/)
    expect(check({ input: null })).toMatch(/object params\.input/)
    expect(check({ input: 3 })).toMatch(/object params\.input/)
  })

  it('treats bindings as data paths, not executable expressions', () => {
    expect(isSafeBindingPath('orders.data')).toBe(true)
    expect(isSafeBindingPath('customer.address.city')).toBe(true)
    expect(isSafeBindingPath('orders.data[0]')).toBe(false)
    expect(isSafeBindingPath('orders.data;alert(1)')).toBe(false)
  })
})
