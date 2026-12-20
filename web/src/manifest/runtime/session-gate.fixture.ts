import type { ApplicationCatalog, ApplicationCatalogOperation, ApplicationCatalogQuery } from '@/generated/engine-v2'
import type { PageManifest } from '@/manifest/schema/page'

const scope = { tenant_id: 't1', kind: 'tenant' } as ApplicationCatalog['business_scope']
const query = (name: string, fields: string[]): ApplicationCatalogQuery => ({
  name, owner_module_id: 'desk.core', capability: 'desk.till', allowed_fields: fields, page_limit: 25, route: `/q/${name}`, scope_policy: 'tenant_shared',
  input_schema: { id: `${name}.in`, version: 1 }, output_schema: { id: `${name}.out`, version: 1 }, presentation: {},
} as ApplicationCatalogQuery)
const operation = (name: string, properties: Record<string, { type?: string; enum?: string[] }>): [ApplicationCatalogOperation, ApplicationCatalog['schemas'][number]] => [{
  operation: name, operation_ref: `desk.core~desk.drawer~${name}`, owner_module_id: 'desk.core', capability: 'desk.drawer', availability: 'available',
  input_schema: { id: `${name}.input`, version: 1 }, output_schema: { id: `${name}.output`, version: 1 }, permissions: [], presentation: { title: name },
} as ApplicationCatalogOperation, { ref: { id: `${name}.input`, version: 1 }, schema: { type: 'object', properties } }]

/** `openInputs` adds the optional opening inputs the published open_session schema takes, such as opening_counts. */
export function gateCatalog(extra: Array<ReturnType<typeof operation>> = [], openInputs: Record<string, { type?: string }> = {}): ApplicationCatalog {
  const ops = [
    operation('open_session', { register: { type: 'string' }, location: {}, opening_float: { type: 'number' }, ...openInputs }),
    operation('open_till', { shift: { type: 'string' }, opening_float: { type: 'number' } }),
    operation('record_sale', { register: { type: 'string' }, location: {}, till_session: { type: 'string' }, items: { type: 'array' } }),
    ...extra,
  ]
  return {
    allowed_entity_choices: [], blockers: [], business_scope: scope, modules: [], published_projections: [], revision: 1,
    published_queries: [
      query('my_session', ['name', 'shift', 'register', 'location', 'cashier', 'opening_float', 'expected_cash', 'creation']),
      query('my_registers', ['name', 'register_name', 'location']),
      query('item_search', ['name', 'item_name', 'price']),
      query('last_close', ['name', 'cashier', 'left_in_drawer', 'closed_at']),
    ],
    published_operations: ops.map(([op]) => op),
    schemas: ops.map(([, schema]) => schema),
  }
}
export { operation as gateOperation }

const resource = (id: string, name: string) => ({ id, query: 'published.query', params: { owner_module_id: 'desk.core', query_name: name } })
export function gateManifest(): PageManifest {
  return {
    apiVersion: 'ui.undakit.dev/v1', kind: 'Page', metadata: { name: 'sell', version: '1', package: 'desk', status: 'active' },
    spec: {
      route: '/sell', runtime: '>=2.0.0 <3.0.0', permissions: [], capabilities: [], offline: 'read_only', actions: [],
      resources: [resource('items', 'item_search'), resource('session', 'my_session'), resource('registers', 'my_registers')],
      layout: { type: 'register', children: [
        { id: 'grid', component: 'product_grid', version: 2, region: 'main', position: 0, props: { bindings: { title: 'item_name' } }, resource_bindings: { items: 'items' } },
        { id: 'tender', component: 'tender_panel', version: 2, region: 'side', position: 1, props: {
          bindings: { submit_operation_ref: 'desk.core~desk.drawer~record_sale' },
          context: { register: 'session.register', location: 'session.location', till_session: 'session.name' },
        } },
      ] },
    },
  } as PageManifest
}
