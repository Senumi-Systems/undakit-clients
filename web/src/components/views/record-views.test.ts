import { describe, expect, it } from 'vitest'
import type { DocTypeSchema, Field, Workflow, WorkflowState } from '@/types/undakit'
import { calendarDateField, parseRecordViewParam, resolveRecordView, supportedRecordViews, visibleRecordViews, type RecordView } from './record-views'

function field(fieldname: string, fieldtype: Field['fieldtype'], extra: Partial<Field> = {}): Field {
  return { fieldname, fieldtype, label: fieldname, options: '', reqd: false, unique: false, default: '', hidden: false, read_only: false, bold: false, in_list_view: false, in_standard_filter: false, search_index: false, description: '', depends_on: '', mandatory_depends_on: '', constraints: null, renamed_from: '', ...extra }
}

function schema(fields: Field[], states: number, hasWorkflow: boolean): DocTypeSchema {
  const workflowStates: WorkflowState[] = Array.from({ length: states }, (_, index) => ({ state: `S${index}`, doc_status: 0, allow_edit: 'all', style: 'default' }))
  return {
    doctype: { name: 'Order', fields } as DocTypeSchema['doctype'],
    permissions: {},
    workflow: hasWorkflow ? { states: workflowStates, transitions: [], state_field: 'status' } : undefined,
  }
}

describe('parseRecordViewParam', () => {
  it.each([
    { value: 'grid', expected: 'grid' },
    { value: 'cards', expected: 'cards' },
    { value: 'board', expected: 'board' },
    { value: 'calendar', expected: 'calendar' },
    { value: 'Cards', expected: undefined },
    { value: 'pivot', expected: undefined },
    { value: undefined, expected: undefined },
    { value: 3, expected: undefined },
  ])('$value reads as $expected', ({ value, expected }) => {
    expect(parseRecordViewParam(value)).toBe(expected)
  })
})

describe('supportedRecordViews', () => {
  const dated = [field('total', 'Currency'), field('due', 'Date')]
  it.each([
    { name: 'no schema yet', schema: undefined, expected: ['grid', 'cards'] },
    { name: 'no workflow', schema: schema(dated, 0, false), expected: ['grid', 'cards'] },
    { name: 'a workflow with no states', schema: schema(dated, 0, true), expected: ['grid', 'cards'] },
    { name: 'a workflow and no date field', schema: schema([field('total', 'Currency')], 3, true), expected: ['grid', 'board', 'cards'] },
    { name: 'a workflow and a date field', schema: schema(dated, 3, true), expected: ['grid', 'board', 'calendar', 'cards'] },
    { name: 'a date field but no workflow', schema: schema(dated, 0, false), expected: ['grid', 'cards'] },
  ])('$name: $expected', ({ schema: value, expected }) => {
    expect(supportedRecordViews(value)).toEqual(expected)
  })

  it.each([
    { name: 'a v2 workflow and a date field', fields: dated, expected: ['grid', 'board', 'calendar', 'cards'] },
    { name: 'a v2 workflow and no date field', fields: [field('total', 'Currency')], expected: ['grid', 'board', 'cards'] },
  ])('shows Board and Calendar from the v2 workflow when the schema has none: $name', ({ fields, expected }) => {
    const v2: Workflow = { state_field: 'status', states: [{ state: 'Draft', doc_status: 0, allow_edit: '', style: 'default' }], transitions: [] }
    expect(supportedRecordViews(schema(fields, 0, false), v2)).toEqual(expected)
  })
})

describe('calendarDateField', () => {
  it('picks the first Date or Datetime field that is not hidden', () => {
    const fields = [field('title', 'Data'), field('secret', 'Date', { hidden: true }), field('ordered', 'Datetime'), field('due', 'Date')]
    expect(calendarDateField(fields)?.fieldname).toBe('ordered')
  })

  it('is undefined when the record type has no date field', () => {
    expect(calendarDateField([field('total', 'Currency')])).toBeUndefined()
  })
})

describe('visibleRecordViews and resolveRecordView', () => {
  it('shows only the views this build renders', () => {
    const all: RecordView[] = ['grid', 'board', 'calendar', 'cards']
    expect(visibleRecordViews(all)).toEqual(['grid', 'board', 'calendar', 'cards'])
  })

  it.each([
    { requested: 'cards', allowed: ['grid', 'cards'], expected: 'cards' },
    { requested: undefined, allowed: ['grid', 'cards'], expected: 'grid' },
    { requested: 'board', allowed: ['grid', 'cards'], expected: 'grid' },
    { requested: 'calendar', allowed: ['grid', 'cards', 'board', 'calendar'], expected: 'calendar' },
  ] as const)('requested $requested resolves to $expected', ({ requested, allowed, expected }) => {
    expect(resolveRecordView(requested, allowed)).toBe(expected)
  })
})
