import type { StepDefinition } from '@/generated/engine-v2'
import type { WorkflowActionCapability } from '@/lib/api/workflows'

interface WorkflowFieldCapability {
  name: string
  label: string
  type: string
  options?: string
}

export function workflowActionOptionValue(action: Pick<WorkflowActionCapability, 'name' | 'version'>): string {
  return `${action.name}@${String(action.version)}`
}

export function applyWorkflowActionCapability(step: StepDefinition, capability: WorkflowActionCapability): StepDefinition {
  if (step.kind !== 'action') return step
  return {
    ...step,
    action: {
      ...step.action,
      name: capability.name,
      version: capability.version,
      input_schema: capability.input_schema,
      input: {},
    },
  }
}

export interface WorkflowActionInputField {
  name: string
  type: string
  required: boolean
  enumValues: string[]
  description: string
}

export function workflowActionInputFields(schema: Record<string, unknown> | undefined): WorkflowActionInputField[] {
  if (schema?.type !== 'object' || !schema.properties || typeof schema.properties !== 'object' || Array.isArray(schema.properties)) return []
  const required = Array.isArray(schema.required) ? schema.required.filter((value): value is string => typeof value === 'string') : []
  return Object.entries(schema.properties).flatMap(([name, raw]) => {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return []
    const property = raw as Record<string, unknown>
    const enumValues = Array.isArray(property.enum) ? property.enum.filter((value): value is string => typeof value === 'string') : []
    let type = typeof property.type === 'string' ? property.type : ''
    if (!type && enumValues.length > 0) type = 'string'
    if (!['string', 'integer', 'number', 'boolean'].includes(type)) return []
    return [{ name, type, required: required.includes(name), enumValues, description: typeof property.description === 'string' ? property.description : '' }]
  })
}

export function isWorkflowEmailField(field: WorkflowFieldCapability): boolean {
  return field.type.toLowerCase() === 'email'
    || (field.type.toLowerCase() === 'data' && field.options?.trim().toLowerCase() === 'email')
}
