import { describe, expect, it } from 'vitest'
import type { ApplicationCatalog, BusinessScope, ReferenceRule } from '@/generated/engine-v2'
import { businessReferenceKey, decodeBusinessReference, findReferenceLookup } from './business-reference'

const scope: BusinessScope = { tenant_id: 'tenant-a', kind: 'legal_entity', legal_entity_id: 'entity-a' }
const catalog: ApplicationCatalog = {
  revision: 2, business_scope: scope, modules: [], published_projections: [], published_operations: [], schemas: [],
  published_queries: [{ owner_module_id: 'warehouse', name: 'locations', capability: 'warehouse.lookup', route: '/api/v1/modules/warehouse/queries/locations', input_schema: { id: 'lookup.input', version: 1 }, output_schema: { id: 'lookup.output', version: 1 }, scope_policy: 'entity_owned', allowed_fields: ['search', 'reference', 'label'], page_limit: 20, presentation: {}, reference_lookup: { resource_type: 'warehouse.location', search_field: 'search', value_field: 'reference', label_field: 'label' } }],
  allowed_entity_choices: [], blockers: [],
}
const rule: ReferenceRule = { kind: 'published_business_ref', capability_name: 'warehouse.lookup', resource_type: 'warehouse.location' }

describe('published BusinessRef lookup', () => {
  it('resolves only a catalog-authorized query declaring the requested resource type', () => {
    expect(findReferenceLookup(catalog, rule)?.name).toBe('locations')
    expect(findReferenceLookup(catalog, { ...rule, resource_type: 'warehouse.bin' })).toBeUndefined()
  })

  it('keeps provider identity and entity scope in the selected reference', () => {
    const reference = { id: 'same-id', provider_id: 'provider.one', resource_type: 'warehouse.location', scope }
    expect(decodeBusinessReference(reference, catalog, rule.resource_type)).toEqual(reference)
    expect(decodeBusinessReference({ ...reference, provider_id: 'provider.two' }, catalog, rule.resource_type).provider_id).toBe('provider.two')
    expect(businessReferenceKey(reference, catalog, rule.resource_type)).not.toBe(businessReferenceKey({ ...reference, provider_id: 'provider.two' }, catalog, rule.resource_type))
    const otherScope: BusinessScope = { ...scope, legal_entity_id: 'entity-b' }
    const otherCatalog = { ...catalog, business_scope: otherScope }
    expect(businessReferenceKey(reference, catalog, rule.resource_type)).not.toBe(businessReferenceKey({ ...reference, scope: otherScope }, otherCatalog, rule.resource_type))
    expect(() => decodeBusinessReference({ ...reference, scope: { ...scope, legal_entity_id: 'entity-b' } }, catalog, rule.resource_type)).toThrow(/scope/)
    expect(() => decodeBusinessReference({ ...reference, resource_type: 'warehouse.bin' }, catalog, rule.resource_type)).toThrow(/resource/)
  })
})
