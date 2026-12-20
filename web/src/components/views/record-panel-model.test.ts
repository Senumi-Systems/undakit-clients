import { describe, expect, it } from 'vitest'
import type { Workflow } from '@/types/undakit'
import { workflowFromCapability } from '@/lib/record-workflow'
import { panelActions, progressIndex, progressStates } from './record-panel-model'

const workflow: Workflow = {
  state_field: 'status',
  states: [
    { state: 'Draft', doc_status: 0, allow_edit: 'all', style: 'default' },
    { state: 'Submitted', doc_status: 1, allow_edit: 'all', style: 'info' },
    { state: 'Paid', doc_status: 1, allow_edit: 'all', style: 'success' },
    { state: 'Cancelled', doc_status: 2, allow_edit: 'all', style: 'danger' },
  ],
  transitions: [
    { action: 'Record payment', from: 'Submitted', to: 'Paid', allowed: 'all' },
    { action: 'Cancel sale', from: 'Submitted', to: 'Cancelled', allowed: 'all' },
    { action: 'Reopen', from: 'Submitted', to: 'Draft', allowed: 'Manager' },
    { action: 'Approve', from: 'Submitted', to: 'Paid', allowed: 'Manager', condition: 'total > 0' },
    { action: 'Send back', from: 'Submitted', to: 'Draft', allowed: 'Manager', require_fields: ['reason'] },
    { action: 'Submit', from: 'Draft', to: 'Submitted', allowed: 'all' },
  ],
}

describe('progressStates', () => {
  it.each([
    { name: 'no workflow', workflow: undefined, want: [] },
    { name: 'drops danger (cancelled-like) states and keeps order', workflow, want: ['Draft', 'Submitted', 'Paid'] },
  ])('$name', ({ workflow: wf, want }) => {
    expect(progressStates(wf).map((state) => state.state)).toEqual(want)
  })
})

describe('progressIndex', () => {
  const states = progressStates(workflow)
  it.each([
    { status: 'Submitted', want: 1 },
    { status: 'Paid', want: 2 },
    { status: 'Cancelled', want: -1 },
    { status: null, want: -1 },
    { status: '', want: -1 },
  ])('status $status is $want', ({ status, want }) => {
    expect(progressIndex(states, status)).toBe(want)
  })
})

describe('panelActions', () => {
  it('lists the runnable transitions in workflow order: first primary, danger destructive, others outline', () => {
    const actions = panelActions(workflow, 'Submitted', ['Manager'])
    expect(actions.map((action) => [action.transition.action, action.variant])).toEqual([
      ['Record payment', 'default'],
      ['Cancel sale', 'destructive'],
      ['Reopen', 'outline'],
    ])
  })

  it.each([
    { name: 'hides transitions the viewer may not run', status: 'Submitted', roles: ['Cashier'], want: ['Record payment', 'Cancel sale'] },
    { name: 'hides transitions with a condition or required fields', status: 'Submitted', roles: ['Manager'], want: ['Record payment', 'Cancel sale', 'Reopen'] },
    { name: 'shows only transitions from the current status', status: 'Draft', roles: [], want: ['Submit'] },
    { name: 'shows nothing without a status', status: null, roles: ['Manager'], want: [] },
    { name: 'shows nothing without a workflow', status: 'Submitted', roles: ['Manager'], want: [], noWorkflow: true },
  ])('$name', ({ status, roles, want, noWorkflow }) => {
    const actions = panelActions(noWorkflow ? undefined : workflow, status, roles)
    expect(actions.map((action) => action.transition.action)).toEqual(want)
  })
})

describe('state tone from the Engine capability', () => {
  // Built from the v2 capability: no per-state style, so the names decide the tone.
  const fromCapability = workflowFromCapability({
    table: 'Sale',
    state_field: 'status',
    initial_state: 'Draft',
    triggers: [],
    fields: [],
    actions: [],
    approval_policies: [],
    transitions: [
      { action: 'Submit', from: 'Draft', to: 'Submitted', allowed: 'all' },
      { action: 'Record payment', from: 'Submitted', to: 'Paid', allowed: 'all' },
      { action: 'Cancel sale', from: 'Submitted', to: 'Cancelled', allowed: 'all' },
    ],
  })

  it('the progress strip leaves out the danger ending', () => {
    expect(progressStates(fromCapability).map((state) => state.state)).toEqual(['Draft', 'Submitted', 'Paid'])
  })

  it('a transition into a danger state is destructive, which renders the danger-quiet button', () => {
    const actions = panelActions(fromCapability, 'Submitted', [])
    expect(actions.map((action) => [action.transition.action, action.variant])).toEqual([
      ['Record payment', 'default'],
      ['Cancel sale', 'destructive'],
    ])
  })
})
