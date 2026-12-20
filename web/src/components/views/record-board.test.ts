import { describe, expect, it } from 'vitest'
import type { Field, Workflow } from '@/types/undakit'
import { boardLaneFields, boardLanes, boardMoveTargets, boardOverLimit, boardRefusal } from './record-board'

const workflow: Workflow = {
  state_field: 'status',
  states: [
    { state: 'Draft', doc_status: 0, allow_edit: 'all', style: 'default' },
    { state: 'Submitted', doc_status: 1, allow_edit: 'all', style: 'info' },
    { state: 'Paid', doc_status: 1, allow_edit: 'all', style: 'success' },
    { state: 'Cancelled', doc_status: 2, allow_edit: 'all', style: 'danger' },
  ],
  transitions: [
    { action: 'Submit', from: 'Draft', to: 'Submitted', allowed: 'all' },
    { action: 'Pay', from: 'Submitted', to: 'Paid', allowed: 'all' },
    { action: 'Cancel', from: 'Submitted', to: 'Cancelled', allowed: 'Manager' },
    { action: 'Refund', from: 'Paid', to: 'Submitted', allowed: 'all', condition: 'has_refund' },
  ],
}

describe('boardMoveTargets', () => {
  it.each([
    ['Draft', undefined, ['Submitted']],
    ['Submitted', ['Clerk'], ['Paid']],
    ['Submitted', ['Manager'], ['Paid', 'Cancelled']],
    ['Paid', ['Manager'], []],
  ])('from %s with roles %j moves to %j', (from, roles, targets) => {
    expect(boardMoveTargets(workflow, from, roles)).toEqual(targets)
  })

  it('leaves out transitions that need a condition, as the record panel does', () => {
    expect(boardMoveTargets(workflow, 'Paid', ['Manager'])).not.toContain('Submitted')
  })

  it('has no moves without a workflow or a status', () => {
    expect(boardMoveTargets(undefined, 'Draft', [])).toEqual([])
    expect(boardMoveTargets(workflow, '', [])).toEqual([])
  })
})

describe('boardRefusal', () => {
  it.each([
    ['Draft', 'Draft', ['Submitted'], ''],
    ['Draft', 'Submitted', ['Submitted'], ''],
    ['Draft', 'Paid', ['Submitted'], 'Not from Draft. Move to Submitted instead.'],
    ['Submitted', 'Draft', ['Paid', 'Cancelled'], 'Not from Submitted. Move to Paid or Cancelled instead.'],
    ['Paid', 'Draft', [], 'Not from Paid. Open the record to change its status.'],
  ])('from %s to %s with targets %j gives %j', (from, to, targets, message) => {
    expect(boardRefusal(from, to, targets)).toBe(message)
  })
})

describe('boardLaneFields', () => {
  const field = (fieldname: string, fieldtype: Field['fieldtype'], extra: Partial<Field> = {}) =>
    ({ fieldname, fieldtype, label: fieldname, ...extra }) as Field

  it.each([
    ['every visible Select and Link', [field('status', 'Select'), field('customer', 'Link'), field('region', 'Select')], ['customer', 'region']],
    ['skips hidden and computed fields', [field('shop', 'Select', { hidden: true }), field('total', 'Currency'), field('group', 'Select', { computed: 'x' })], []],
    ['never the status field', [field('status', 'Select')], []],
  ])('lists %s', (_name, fields, expected) => {
    expect(boardLaneFields(fields, 'status').map((lane) => lane.fieldname)).toEqual(expected)
  })
})

describe('boardLanes', () => {
  it('groups in first-seen order and puts the empty lane last', () => {
    const rows = [{ name: 'a', shop: 'Juja' }, { name: 'b', shop: '' }, { name: 'c', shop: 'Mama' }, { name: 'd', shop: 'Juja' }]
    const lanes = boardLanes(rows, 'shop', 'No shop')
    expect(lanes.map((lane) => [lane.label, lane.rows.map((row) => row.name)])).toEqual([
      ['Juja', ['a', 'd']],
      ['Mama', ['c']],
      ['No shop', ['b']],
    ])
  })
})

describe('boardOverLimit', () => {
  it.each([
    [5, 4, 1],
    [4, 4, 0],
    [9, undefined, 0],
    [0, 0, 0],
  ])('%i records against a limit of %s is over by %i', (total, limit, over) => {
    expect(boardOverLimit(total, limit)).toBe(over)
  })
})
