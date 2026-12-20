import { describe, expect, it } from 'vitest'
import fixture from '../../contract-fixtures/organizational-runtime-v1.json'

describe('organizational runtime contract fixture', () => {
  it('uses the shared v1 vocabulary and reference contract', () => {
    expect(fixture.version).toBe('1')
    expect(fixture.resource_kinds).toHaveLength(17)
    expect(fixture.resource_kinds[0]).toBe('doctype')
    expect(fixture.resource_kinds).not.toContain('entity')
    expect(fixture.resource_kinds).toContain('capability')
    expect(fixture.resource_kinds).toContain('package')
    expect(fixture.reference_capability.ref).toEqual({ namespace: 'inventory', name: 'add_stock', version: 1 })
    expect(fixture.reference_event.required).toEqual(['id', 'source', 'site', 'occurred_at', 'data', 'causation_id'])
  })
})
