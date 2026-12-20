import type { ApplicationCatalog, BusinessRef, ReferenceRule } from '@/generated/engine-v2'

export function findReferenceLookup(catalog: ApplicationCatalog | null | undefined, rule: ReferenceRule) {
  if (rule.kind !== 'published_business_ref') return undefined
  return catalog?.published_queries.find((query) =>
    query.capability === rule.capability_name && query.reference_lookup?.resource_type === rule.resource_type,
  )
}

export function decodeBusinessReference(value: unknown, catalog: ApplicationCatalog, resourceType: string): BusinessRef {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new TypeError('Published lookup value is not a BusinessRef')
  const reference = value as Partial<BusinessRef>
  const scope = catalog.business_scope
  if (typeof reference.id !== 'string' || !reference.id.trim() || typeof reference.provider_id !== 'string' || !reference.provider_id.trim() || reference.resource_type !== resourceType || !reference.scope ||
    reference.scope.tenant_id !== scope.tenant_id || reference.scope.kind !== scope.kind ||
    (scope.kind === 'legal_entity' && (reference.scope.kind !== 'legal_entity' || reference.scope.legal_entity_id !== scope.legal_entity_id)) ||
    (scope.kind === 'tenant' && reference.scope.kind !== 'tenant')) {
    throw new TypeError('Published lookup BusinessRef does not match its resource or catalog scope')
  }
  return reference as BusinessRef
}

export function businessReferenceKey(value: unknown, catalog: ApplicationCatalog, resourceType: string): string {
  const reference = decodeBusinessReference(value, catalog, resourceType)
  return JSON.stringify([
    reference.provider_id,
    reference.resource_type,
    reference.id,
    reference.scope.tenant_id,
    reference.scope.kind,
    reference.scope.kind === 'legal_entity' ? reference.scope.legal_entity_id : '',
  ])
}
