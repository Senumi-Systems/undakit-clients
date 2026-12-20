import { describe, expect, it } from 'vitest'
import { identifyingFilters } from './prerequisite-records'

describe('identifyingFilters', () => {
  const bindings = { register: 'REG-001' }
  const actor = 'cashier@example.com'
  const cases: { name: string; fields: Record<string, unknown>; matchFields?: string[]; want: [string, string, unknown][] }[] = [
    { name: 'literal strings identify', fields: { status: 'Open' }, want: [['status', '=', 'Open']] },
    { name: 'bindings resolve', fields: { register_code: '$binding.register' }, want: [['register_code', '=', 'REG-001']] },
    { name: 'actor resolves', fields: { opened_by: '$actor' }, want: [['opened_by', '=', actor]] },
    { name: 'generated, time and input values are skipped', fields: { reference: '$generated', opened_at: '$now', day: '$today', opening_cash: '$input.opening_cash' }, want: [] },
    { name: 'unbound binding is skipped', fields: { register_code: '$binding.missing' }, want: [] },
    { name: 'non-string values are skipped', fields: { opening_cash: 0, status: 'Open' }, want: [['status', '=', 'Open']] },
    { name: 'match_fields narrows to the named fields', fields: { register_code: '$binding.register', status: 'Open' }, matchFields: ['register_code'], want: [['register_code', '=', 'REG-001']] },
    { name: 'match_fields on a renamable record uses its reference only', fields: { reference: '$binding.register', register_name: 'Main till' }, matchFields: ['reference'], want: [['reference', '=', 'REG-001']] },
    { name: 'match_fields naming a generated field identifies nothing', fields: { reference: '$generated', status: 'Open' }, matchFields: ['reference'], want: [] },
    { name: 'match_fields naming an absent field identifies nothing', fields: { status: 'Open' }, matchFields: ['register_code'], want: [] },
  ]
  it.each(cases)('$name', ({ fields, matchFields, want }) => {
    expect(identifyingFilters({ fields, bindings, actor, matchFields })).toEqual(want)
  })
})
