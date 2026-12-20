import { useQueries } from '@tanstack/react-query'
import { doctypeSchemaQuery } from '@/lib/api/doctype-schema'
import type { ViewComponentProps } from './registry'
import { PublishedCheckoutPanel } from './PublishedCheckoutPanel'
import { ViewActionCheckoutPanel } from './ViewActionCheckoutPanel'
import { checkoutTargetDoctypes, resolveCheckoutRoute } from './checkout-route'
import { useBusinessCatalog } from '@/lib/business-catalog-context'
import { humanizeIdentifier } from '@/components/layout/module-navigation'

export default function PaymentPanel(props: ViewComponentProps) {
  const catalog = useBusinessCatalog()
  const bound = Boolean(props.config.bindings?.checkout_operation_ref)
  const schemas = useQueries({
    queries: checkoutTargetDoctypes(props.config).map((doctype) => ({
      ...doctypeSchemaQuery(doctype),
      enabled: !bound,
    })),
  })
  const route = schemas.some((query) => query.isError)
    ? { kind: 'unavailable' as const, ownerModuleIds: [] }
    : resolveCheckoutRoute(props.config, schemas.map((query) => query.data?.doctype), catalog)

  switch (route.kind) {
    case 'published':
      return <PublishedCheckoutPanel {...props} config={{ ...props.config, bindings: { ...props.config.bindings, checkout_operation_ref: route.operationRef } }} />
    case 'view-action':
      return <ViewActionCheckoutPanel {...props} />
    case 'loading':
      return <div className="rounded-xl border p-4 text-sm text-muted-foreground" role="status">Preparing checkout…</div>
    case 'unavailable':
      return (
        <div className="rounded-xl border border-dashed p-4" role="status">
          <p className="text-sm font-medium">Checkout is unavailable on this screen</p>
          <p className="mt-1 text-sm text-muted-foreground">
            {route.ownerModuleIds.length > 0
              ? `Sales here are recorded by the ${route.ownerModuleIds.map(humanizeIdentifier).join(', ')} module, which has no checkout this screen can use. Ask an administrator to connect the screen to that module's checkout.`
              : 'The record types this screen writes could not be checked. Reload the page, or ask an administrator if it keeps happening.'}
          </p>
        </div>
      )
  }
}
