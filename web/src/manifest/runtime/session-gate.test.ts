import { describe, expect, it } from 'vitest'
import { gateCatalog, gateManifest, gateOperation } from './session-gate.fixture'
import { optionInput, optionLabel, registerContextValue, sessionGatePlan } from './session-gate'

describe('sessionGatePlan', () => {
  it('finds the context resource, the operation that opens its row, the amount input and the options resource', () => {
    const plan = sessionGatePlan(gateManifest(), gateCatalog())!
    expect(plan.session.id).toBe('session')
    expect(plan.problem).toBeUndefined()
    expect(plan.operation?.operation).toBe('open_session')
    expect(plan.amountField).toBe('opening_float')
    expect(plan.chosen).toEqual(['register', 'location'])
    expect(plan.options?.id).toBe('registers')
  })

  it('takes the options from the session module even when another catalogue query is unread', () => {
    const manifest = gateManifest()
    manifest.spec.resources.push({ id: 'lookup', query: 'published.query', params: { owner_module_id: 'inventory.core', query_name: 'item_search' } } as never)
    const plan = sessionGatePlan(manifest, gateCatalog())!
    expect(plan.options?.id).toBe('registers')
  })

  it('has no gate when no component maps context from a resource', () => {
    const manifest = gateManifest()
    manifest.spec.layout.children[1].props = {}
    expect(sessionGatePlan(manifest, gateCatalog())).toBeNull()
  })

  it('reports a problem instead of guessing when two operations match', () => {
    const plan = sessionGatePlan(gateManifest(), gateCatalog([gateOperation('reopen', { register: {}, location: {}, opening_float: {} })]))!
    expect(plan.operation).toBeUndefined()
    expect(plan.problem).toBeTruthy()
  })

  it('maps an option row to the operation input; the missing field is the row itself', () => {
    const row = { name: 'REG-2', register_name: 'Front counter', location: 'LOC-1' }
    expect(optionInput(row, ['register', 'location'])).toEqual({ register: 'REG-2', location: 'LOC-1' })
    expect(optionLabel(row, ['register', 'location'])).toBe('Front counter')
  })
})

describe('registerContextValue', () => {
  const manifest = (context: Record<string, string>) => ({
    spec: { layout: { children: [{ id: 'tender', component: 'tender_panel', props: { context } }] } },
  }) as unknown as Parameters<typeof registerContextValue>[0]
  const resources = { session: { data: { data: [{ name: 'TILL-1', location: 'Main shop' }] } } }

  it.each<{ name: string; context: Record<string, string>; key: string; want: string | null }>([
    { name: 'the mapped field of the open session row', context: { location: 'session.location' }, key: 'location', want: 'Main shop' },
    { name: 'no component maps the key', context: { register: 'session.register' }, key: 'location', want: null },
    { name: 'the row lacks the field', context: { location: 'session.depot' }, key: 'location', want: null },
    { name: 'the resource has no rows', context: { location: 'registers.location' }, key: 'location', want: null },
  ])('reads $name', ({ context, key, want }) => {
    expect(registerContextValue(manifest(context), resources, key)).toBe(want)
  })
})
