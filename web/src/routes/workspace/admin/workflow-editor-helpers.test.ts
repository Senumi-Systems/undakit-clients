import { describe, expect, it } from 'vitest'
import type { StepDefinition } from '@/generated/engine-v2'
import type { WorkflowActionCapability } from '@/lib/api/workflows'
import { applyWorkflowActionCapability, isWorkflowEmailField, workflowActionInputFields, workflowActionOptionValue } from './workflow-editor-helpers'

describe('isWorkflowEmailField', () => {
  it('accepts the built-in Email field type', () => {
    expect(isWorkflowEmailField({ name: 'email', label: 'Email', type: 'Email' })).toBe(true)
  })

  it('accepts a Data field configured with the Email option', () => {
    expect(isWorkflowEmailField({ name: 'email', label: 'Email', type: 'Data', options: ' Email ' })).toBe(true)
  })

  it('does not treat other Data fields as email recipients', () => {
    expect(isWorkflowEmailField({ name: 'phone', label: 'Phone', type: 'Data', options: 'Phone' })).toBe(false)
  })
})

describe('registered workflow action capabilities', () => {
  const capability: WorkflowActionCapability = {
    name: 'request.assign', version: 2, class: 'external', input_schema: 'request.assign.input',
    input_schema_ref: { id: 'request.assign.input', version: 2 },
    input_definition: { type: 'object', properties: { user_id: { type: 'string' } } },
    output_schema_ref: { id: 'request.assign.output', version: 1 },
    output_definition: { type: 'object', properties: { assigned: { type: 'boolean' } } },
    required_permission: { resource: 'Service Request', operation: 'assign', owner_only: false },
  }

  it('uses a stable name and version for the picker option', () => {
    expect(workflowActionOptionValue(capability)).toBe('request.assign@2')
  })

  it('copies registered action identity and input schema into the workflow step', () => {
    const step: StepDefinition = { id: 'assign', kind: 'action', action: { name: '', version: 1, input_schema: '', input: {}, next: 'done' } }
    expect(applyWorkflowActionCapability(step, capability)).toEqual({
      ...step,
      action: { name: 'request.assign', version: 2, input_schema: 'request.assign.input', input: {}, next: 'done' },
    })
  })

  it('describes supported fields from a registered input schema', () => {
    expect(workflowActionInputFields({
      type: 'object', required: ['priority'], properties: {
        priority: { type: 'string', enum: ['low', 'high'], description: 'Request priority' },
        notify: { type: 'boolean' },
        metadata: { type: 'object' },
      },
    })).toEqual([
      { name: 'priority', type: 'string', required: true, enumValues: ['low', 'high'], description: 'Request priority' },
      { name: 'notify', type: 'boolean', required: false, enumValues: [], description: '' },
    ])
  })
})
