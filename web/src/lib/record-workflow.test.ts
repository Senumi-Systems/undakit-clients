import { describe, expect, it } from 'vitest'
import type { WorkflowTableCapability } from '@/lib/api/workflows'
import { statusTone } from './status-tone'
import { styleFromStateName, transitionMayRun, workflowFromCapability } from './record-workflow'

function capability(extra: Partial<WorkflowTableCapability> = {}): WorkflowTableCapability {
  return {
    table: 'Order',
    state_field: 'stage',
    initial_state: 'New',
    triggers: [],
    fields: [],
    actions: [],
    approval_policies: [],
    transitions: [
      { action: 'Accept', from: 'New', to: 'Accepted', allowed: 'Manager, Clerk' },
      { action: 'Prepare', from: 'Accepted', to: 'Ready' },
      { action: 'Cancel', from: 'New', to: 'Cancelled', allowed: 'Manager', required_fields: ['reason'] },
    ],
    ...extra,
  }
}

describe('workflowFromCapability', () => {
  it('orders states as initial state first, then each from and to in transition order, without repeats', () => {
    const workflow = workflowFromCapability(capability())
    expect(workflow?.states.map((state) => state.state)).toEqual(['New', 'Accepted', 'Ready', 'Cancelled'])
  })

  it('keeps the initial state first even when no transition starts from it', () => {
    const workflow = workflowFromCapability(capability({ initial_state: 'Draft', transitions: [{ action: 'Accept', from: 'New', to: 'Accepted' }] }))
    expect(workflow?.states.map((state) => state.state)).toEqual(['Draft', 'New', 'Accepted'])
  })

  it('maps the state field, the joined roles and the required fields', () => {
    const workflow = workflowFromCapability(capability())
    expect(workflow?.state_field).toBe('stage')
    expect(workflow?.transitions).toEqual([
      { action: 'Accept', from: 'New', to: 'Accepted', allowed: 'Manager, Clerk', require_fields: [] },
      { action: 'Prepare', from: 'Accepted', to: 'Ready', allowed: '', require_fields: [] },
      { action: 'Cancel', from: 'New', to: 'Cancelled', allowed: 'Manager', require_fields: ['reason'] },
    ])
  })

  it('defaults the state style fields the capability does not carry', () => {
    const workflow = workflowFromCapability(capability())
    expect(workflow?.states[0]).toEqual({ state: 'New', doc_status: 0, allow_edit: '', style: 'default' })
  })

  it.each([
    { name: 'cancelled-like endings are danger', state: 'Cancelled', want: 'danger' },
    { name: 'voided is danger', state: 'Voided', want: 'danger' },
    { name: 'rejected, declined and failed are danger', state: 'Rejected', want: 'danger' },
    { name: 'declined is danger', state: 'Declined', want: 'danger' },
    { name: 'failed is danger', state: 'Failed', want: 'danger' },
    { name: 'lost is danger', state: 'Lost', want: 'danger' },
    { name: 'paid is success', state: 'Paid', want: 'success' },
    { name: 'completed and done are success', state: 'Completed', want: 'success' },
    { name: 'approved and closed are success', state: 'Approved', want: 'success' },
    { name: 'delivered and received are success', state: 'Delivered', want: 'success' },
    { name: 'draft is default', state: 'Draft', want: 'default' },
    { name: 'new and open are default', state: 'New', want: 'default' },
    { name: 'open is default', state: 'Open', want: 'default' },
    { name: 'anything else on the main path is info', state: 'Submitted', want: 'info' },
    { name: 'trims the name before matching', state: '  Paid ', want: 'success' },
  ])('$name', ({ state, want }) => {
    expect(styleFromStateName(state)).toBe(want)
  })

  it('gives each state a tone from its name, so the badges and board dots read the path', () => {
    const workflow = workflowFromCapability(capability({
      initial_state: 'Draft',
      transitions: [
        { action: 'Submit', from: 'Draft', to: 'Submitted' },
        { action: 'Record payment', from: 'Submitted', to: 'Paid' },
        { action: 'Cancel sale', from: 'Submitted', to: 'Cancelled' },
      ],
    }))
    const tone = (value: string) => statusTone(value, { workflow })
    expect([tone('Draft'), tone('Submitted'), tone('Paid'), tone('Cancelled')]).toEqual(['neutral', 'info', 'success', 'danger'])
  })

  it('has no workflow without transitions', () => {
    expect(workflowFromCapability(capability({ transitions: [] }))).toBeUndefined()
  })
})

describe('transitionMayRun', () => {
  it.each([
    ['no allowed roles means anyone', '', ['Clerk'], true],
    ['all means anyone', 'all', undefined, true],
    ['a held role among joined roles', 'Manager, Clerk', ['Clerk'], true],
    ['a joined role the user lacks', 'Manager, Clerk', ['Cashier'], false],
    ['no signed-in roles', 'Manager', undefined, false],
    ['the admin role runs any transition', 'Manager', ['Administrator'], true],
  ])('%s', (_name, allowed, roles, expected) => {
    expect(transitionMayRun(allowed, roles)).toBe(expected)
  })
})
