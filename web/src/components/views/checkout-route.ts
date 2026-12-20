import type { ApplicationCatalog } from '@/generated/engine-v2'
import type { DocType } from '@/types/undakit'
import type { RegisteredComponentConfig } from './registry'
import { recordAccessFor } from './owned-module-policy'

export type CheckoutRoute =
  | { kind: 'loading' }
  | { kind: 'published'; operationRef: string }
  | { kind: 'view-action' }
  | { kind: 'unavailable'; ownerModuleIds: string[] }

export function checkoutTargetDoctypes(config: RegisteredComponentConfig): string[] {
  const names = (config.actions ?? []).map((action) => action.config?.target_doctype).filter((name): name is string => typeof name === 'string' && name !== '')
  return [...new Set(names)]
}

// A checkout that writes owner-controlled records must settle through the
// owning module's published checkout operation; the generic view-action path
// is only for unowned records.
export function resolveCheckoutRoute(
  config: RegisteredComponentConfig,
  targets: Array<DocType | undefined>,
  catalog: ApplicationCatalog | null | undefined,
): CheckoutRoute {
  const bound = config.bindings?.checkout_operation_ref
  if (bound) return { kind: 'published', operationRef: bound }
  if (targets.some((target) => target === undefined)) return { kind: 'loading' }
  const owners = [...new Set(targets.flatMap((target) => {
    const access = target ? recordAccessFor(target) : { kind: 'generic' as const }
    return access.kind === 'published' ? [access.ownerModuleId] : []
  }))]
  if (owners.length === 0) return { kind: 'view-action' }
  const operations = catalog?.published_operations.filter((operation) =>
    owners.includes(operation.owner_module_id) && operation.checkout && operation.availability === 'available',
  ) ?? []
  if (owners.length === 1 && operations.length === 1) return { kind: 'published', operationRef: operations[0].operation_ref }
  return { kind: 'unavailable', ownerModuleIds: owners }
}
