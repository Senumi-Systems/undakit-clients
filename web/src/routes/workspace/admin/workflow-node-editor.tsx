import { useEffect, useMemo, useRef, useState } from 'react'
import { Link } from '@tanstack/react-router'
import { ArrowDown, Check, Circle, Clock3, GitBranch, Send, Trash2, UserRoundCheck } from 'lucide-react'
import { Background, Controls, Handle, MarkerType, Position, ReactFlow, ReactFlowProvider, useReactFlow, type Connection, type Edge, type Node, type NodeChange, type NodeProps } from '@xyflow/react'
import '@xyflow/react/dist/style.css'
import { Button } from '@/components/ui/button'
import { Accordion } from '@/components/ui/accordion'
import { Checkbox } from '@/components/ui/checkbox'
import { Field } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { RadioGroup } from '@/components/ui/radio-group'
import { Textarea } from '@/components/ui/textarea'
import type { RequestKind, ResponseKind, StepDefinition, StepKind, WorkflowDefinition } from '@/generated/engine-v2'
import type { WorkflowTableCapability } from '@/lib/api/workflows'
import { applyWorkflowActionCapability, isWorkflowEmailField, workflowActionInputFields, workflowActionOptionValue } from './workflow-editor-helpers'
import { Badge, Card } from '@/components/ui/primitives'
import './workflow-flow.css'
import { SelectField } from '@/components/ui/select-field'

const responseLabels: Record<ResponseKind, string> = { approve: 'Approved', reject: 'Declined', return_for_changes: 'Return for changes', provide_information: 'Information provided', acknowledge: 'Acknowledged', complete: 'Completed' }

function allowedResponseKinds(kind: RequestKind): ResponseKind[] {
  switch (kind) {
    case 'approval': return ['approve', 'reject', 'return_for_changes']
    case 'review':
    case 'task': return ['complete', 'return_for_changes']
    case 'information': return ['provide_information']
    case 'acknowledgment': return ['acknowledge']
  }
}

type WorkflowNodeData = { step: StepDefinition; isEntry: boolean; mobileLayout: boolean }
type WorkflowNodeType = Node<WorkflowNodeData, 'workflowStep'>
type WorkflowStartNodeType = Node<{ mobileLayout: boolean }, 'workflowStart'>

function stepRoutes(step: StepDefinition) {
  if (step.kind === 'action') return [{ key: 'next', label: 'Next', target: step.action.next }]
  if (step.kind === 'condition') return [{ key: 'if_true', label: 'Yes', target: step.condition.if_true }, { key: 'if_false', label: 'No', target: step.condition.if_false }]
  if (step.kind === 'human') return allowedResponseKinds(step.human.request.kind).map((key) => ({ key, label: responseLabels[key], target: step.human.outcomes[key] || '' }))
  if (step.kind === 'wait') return [{ key: 'on_event', label: 'Reply received', target: step.wait.on_event || '' }, { key: 'on_timeout', label: 'Time expired', target: step.wait.on_timeout }]
  return []
}

function FlowStepNode({ data, selected }: NodeProps<WorkflowNodeType>) {
  const { step, isEntry, mobileLayout } = data
  const routes = stepRoutes(step)
  return <Card className={`undakit-flow-node undakit-flow-node--${step.kind} ${selected ? 'is-selected' : ''}`}>
    <Handle type="target" position={mobileLayout ? Position.Top : Position.Left} aria-label="Connection from previous step" />
    <div className="undakit-flow-node__top"><span className="undakit-flow-node__icon"><NodeIcon kind={step.kind} /></span><div className="min-w-0 flex-1"><div className="flex flex-wrap items-center gap-1.5"><Badge variant="secondary" className="undakit-flow-kind">{step.kind === 'human' ? 'Approval' : step.kind === 'end' ? 'Finish' : step.kind}</Badge>{isEntry && <Badge className="undakit-flow-start">Starts here</Badge>}</div><p className="undakit-flow-node__title">{nodeTitle(step)}</p></div></div>
    <p className="undakit-flow-node__hint">{nodeHint(step)}</p>
    {routes.map((route, index) => <div key={route.key} className={`undakit-flow-route ${routes.length === 1 && !mobileLayout ? 'undakit-flow-route--single' : ''}`} style={routes.length === 1 && !mobileLayout ? undefined : { left: `${((index + 1) / (routes.length + 1)) * 100}%` }}><span>{route.label}</span><Handle id={route.key} type="source" position={mobileLayout || routes.length > 1 ? Position.Bottom : Position.Right} aria-label={`Continue: ${route.label}`} /></div>)}
  </Card>
}

function FlowStartNode({ data }: NodeProps<WorkflowStartNodeType>) {
  return <Card className={`undakit-flow-start-node ${data.mobileLayout ? 'undakit-flow-start-node--mobile' : ''}`}><span className="undakit-flow-node__icon"><Circle className="h-4 w-4 fill-current" /></span><div><p className="font-semibold">Workflow starts</p><p className="text-xs text-muted-foreground">Entry point</p></div><Handle id="start" type="source" position={data.mobileLayout ? Position.Bottom : Position.Right} aria-label="Connect workflow start" /></Card>
}

const nodeTypes = { workflowStep: FlowStepNode, workflowStart: FlowStartNode }

type GraphProps = {
  layoutKey: boolean
  nodes: (WorkflowNodeType | WorkflowStartNodeType)[]
  edges: Edge[]
  onSelect: (id: string) => void
  onNodesChange: (changes: NodeChange<WorkflowNodeType | WorkflowStartNodeType>[]) => void
  onConnect: (connection: Connection) => void
  onDeleteEdges: (edges: Edge[]) => void
  onDropStep: (kind: StepKind, position: { x: number; y: number }) => void
}

function FlowGraph({ layoutKey, nodes, edges, onSelect, onNodesChange, onConnect, onDeleteEdges, onDropStep }: GraphProps) {
  const { fitView, screenToFlowPosition } = useReactFlow<WorkflowNodeType | WorkflowStartNodeType>()
  const [dragOver, setDragOver] = useState(false)
  useEffect(() => {
    const duration = window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 140
    void fitView({ padding: 0.22, duration })
  }, [fitView, layoutKey, nodes.length])
  const handleDrop = (event: React.DragEvent) => {
    event.preventDefault()
    setDragOver(false)
    const kind = event.dataTransfer.getData('application/x-undakit-workflow-step') as StepKind
    if (!['action', 'condition', 'human', 'wait', 'end'].includes(kind)) return
    const cursor = screenToFlowPosition({ x: event.clientX, y: event.clientY })
    onDropStep(kind, { x: cursor.x - 124, y: cursor.y - 56 })
  }
  return <ReactFlow<WorkflowNodeType | WorkflowStartNodeType>
    nodes={nodes} edges={edges} nodeTypes={nodeTypes}
    onNodeClick={(_, node) => node.id !== '__workflow_start__' && onSelect(node.id)}
    onNodesChange={onNodesChange} onConnect={onConnect} onEdgesDelete={onDeleteEdges}
    className={dragOver ? 'is-drop-target' : undefined}
    onDragEnter={() => setDragOver(true)}
    onDragLeave={() => setDragOver(false)}
    onDragOver={(event) => { event.preventDefault(); event.dataTransfer.dropEffect = 'copy'; setDragOver(true) }}
    onDrop={handleDrop}
    fitView fitViewOptions={{ padding: 0.22 }} nodesDraggable nodesConnectable edgesFocusable nodesFocusable
    deleteKeyCode={['Backspace', 'Delete']}
    ariaLabelConfig={{ 'node.a11yDescription.default': 'Press Enter to select and edit this step' }}
  >
    <Background color="var(--border)" gap={22} size={1} />
    <Controls position="bottom-left" showInteractive={false} />
  </ReactFlow>
}

function initialPositions(definition: WorkflowDefinition, mobileLayout = false) {
  const depth = new Map<string, number>([[definition.entry, 0]])
  const queue = [definition.entry]
  while (queue.length) {
    const current = queue.shift()!
    const source = definition.steps.find((step) => step.id === current)
    if (!source) continue
    for (const route of stepRoutes(source)) {
      if (route.target && !depth.has(route.target)) {
        depth.set(route.target, (depth.get(current) || 0) + 1)
        queue.push(route.target)
      }
    }
  }
  let extra = Math.max(0, ...depth.values()) + 1
  const buckets = new Map<number, StepDefinition[]>()
  for (const step of definition.steps) {
    const column = depth.get(step.id) ?? extra++
    const bucket = buckets.get(column) || []
    bucket.push(step)
    buckets.set(column, bucket)
  }
  const positions: Record<string, { x: number; y: number }> = {}
  if (mobileLayout) {
    const ordered: StepDefinition[] = []
    const seen = new Set<string>()
    const mobileQueue = [definition.entry]
    while (mobileQueue.length) {
      const id = mobileQueue.shift()!
      if (seen.has(id)) continue
      const step = definition.steps.find((candidate) => candidate.id === id)
      if (!step) continue
      seen.add(id)
      ordered.push(step)
      for (const route of stepRoutes(step)) if (route.target && !seen.has(route.target)) mobileQueue.push(route.target)
    }
    for (const step of definition.steps) if (!seen.has(step.id)) ordered.push(step)
    ordered.forEach((step, index) => { positions[step.id] = { x: 40, y: 130 + index * 190 } })
    return positions
  }
  for (const [column, steps] of buckets) {
    steps.forEach((step, row) => { positions[step.id] = { x: 80 + column * 310, y: 80 + row * 180 } })
  }
  return positions
}

function makeStep(kind: StepKind, index: number, fallback: string): StepDefinition {
  const id = `${kind}-${index}`
  switch (kind) {
    case 'action': return { id, kind, action: { name: '', version: 1, input_schema: '', input: {}, next: fallback } }
    case 'condition': return { id, kind, condition: { expression: '', if_true: fallback, if_false: fallback } }
    case 'human': return { id, kind, human: {
      request: { kind: 'approval', subject: 'instance_subject', title: 'Review request', message: '', due_after_seconds: 86400 },
      outcomes: Object.fromEntries(allowedResponseKinds('approval').map((response) => [response, fallback])), on_expired: fallback, on_cancelled: fallback, on_stale: fallback,
    } }
    case 'wait': return { id, kind, wait: { event_type: '', correlation_field: '', timeout_seconds: 86400, on_event: fallback, on_timeout: fallback } }
    case 'end': return { id, kind, end: { outcome: 'complete' } }
  }
}

function updateStep(definition: WorkflowDefinition, id: string, next: StepDefinition): WorkflowDefinition {
  return { ...definition, steps: definition.steps.map((step) => step.id === id ? next : step) }
}

function nodeTitle(step: StepDefinition) {
  switch (step.kind) {
    case 'action': return step.action.name || 'Action'
    case 'condition': return step.condition.expression || 'Check a condition'
    case 'human': return step.human.request.title || 'Approval'
    case 'wait': return step.wait.event_type || 'Wait for an event'
    case 'end': return step.end.outcome ? step.end.outcome[0].toUpperCase() + step.end.outcome.slice(1) : 'Finish'
  }
}

function nodeHint(step: StepDefinition) {
  switch (step.kind) {
    case 'action': return 'Connect to what happens next'
    case 'condition': return 'Choose a Yes or No path'
    case 'human': return 'Approved or declined'
    case 'wait': return 'Event received or time expired'
    case 'end': return 'Process complete'
  }
}

function NodeIcon({ kind }: { kind: StepKind }) {
  const Icon = kind === 'action' ? Send : kind === 'condition' ? GitBranch : kind === 'human' ? UserRoundCheck : kind === 'wait' ? Clock3 : Check
  return <Icon className="h-4 w-4" aria-hidden="true" />
}

function RouteSelect({ label, value, steps, onChange }: { label: string; value: string; steps: StepDefinition[]; onChange: (value: string) => void }) {
  return <label className="block space-y-1 text-xs text-muted-foreground">{label}<SelectField  value={value} onChange={(event) => onChange(event.target.value)}><option value="">Choose next step</option>{steps.map((step) => <option key={step.id} value={step.id}>{nodeTitle(step)}</option>)}</SelectField></label>
}

export function NodeInspector({ step, steps, fields, approvalPolicies, approvalAvailability = [], onChange, inputDrafts, onInputDraftChange, onRename }: {
  step: StepDefinition
  steps: StepDefinition[]
  fields?: WorkflowTableCapability
  approvalPolicies: string[]
  approvalAvailability?: { policy_id: string; availability_known: boolean; eligible_reviewer_available: boolean }[]
  onChange: (step: StepDefinition) => void
  inputDrafts: Record<string, string>
  onInputDraftChange: (stepID: string, value: string) => void
  onRename: (oldID: string, newID: string) => void
}) {
  const rename = (id: string) => onRename(step.id, id.trim().replace(/[^a-zA-Z0-9_-]/g, '-'))
  const actionInput = step.kind === 'action' && step.action.input && typeof step.action.input === 'object' ? step.action.input as Record<string, unknown> : {}
  const updateInputs = (updates: Record<string, unknown>) => step.kind === 'action' && onChange({ ...step, action: { ...step.action, input: { ...actionInput, ...updates } } })
  const updateInput = (key: string, value: unknown) => updateInputs({ [key]: value })
  const emailFields = fields?.fields.filter(isWorkflowEmailField) ?? []
  const registeredActions = fields?.actions ?? []
  const selectedActionValue = step.kind === 'action' ? workflowActionOptionValue(step.action) : ''
  const selectedActionCapability = step.kind === 'action' ? registeredActions.find((action) => workflowActionOptionValue(action) === selectedActionValue) : undefined
  const inputFields = workflowActionInputFields(selectedActionCapability?.input_definition)
  const inputProperties = selectedActionCapability?.input_definition?.properties
  const hasSchemaDrivenInputs = Boolean(inputFields.length > 0 && inputProperties && typeof inputProperties === 'object' && !Array.isArray(inputProperties) && inputFields.length === Object.keys(inputProperties).length)
  const transitions = fields?.transitions ?? []
  const statusFields = fields?.fields.filter((field) => field.type === 'Select') ?? []
  const selectedApprovalAvailability = step.kind === 'human' && step.human.request.kind === 'approval'
    ? approvalAvailability.find((item) => item.policy_id === step.human.request.policy_id)
    : undefined
  const statusField = statusFields.find((field) => field.name === actionInput.state_field)
  const statusOptions = statusField?.options?.split(/[\n,]/).map((value) => value.trim()).filter(Boolean) ?? []
  const conditionFields = fields?.fields ?? []
  const selectedConditionField = step.kind === 'condition' ? conditionFields.find((field) => field.name === step.condition.field?.field) : undefined
  const updateCondition = (field: string, operator: string, value: unknown) => step.kind === 'condition' && onChange({ ...step, condition: { ...step.condition, expression: '', field: { field, operator, ...(operator === 'is_empty' || operator === 'is_not_empty' ? {} : { value }) } } })
  return <aside className="undakit-workflow-inspector" aria-label={`${step.kind} settings`}>
    <header className="undakit-workflow-inspector__header">
      <span className={`undakit-flow-node__icon undakit-flow-node__icon--${step.kind}`}><NodeIcon kind={step.kind} /></span>
      <div className="min-w-0"><Badge variant="secondary" className="undakit-flow-kind">{step.kind === 'human' ? 'Approval' : step.kind === 'end' ? 'Finish' : step.kind}</Badge><h3 className="undakit-workflow-inspector__title">{nodeTitle(step)}</h3></div>
    </header>
    <div className="undakit-workflow-inspector__body">
      {step.kind === 'action' && <section className="undakit-workflow-inspector__section" aria-label="Registered action">
        <div><h4>Action</h4><p>Choose an approved action. Undakit checks its permission again when the workflow runs.</p></div>
        {registeredActions.length === 1 && selectedActionCapability
          ? <div className="undakit-workflow-action-choice"><span>Registered action</span><Badge variant="outline">{selectedActionCapability.name} · v{selectedActionCapability.version}</Badge></div>
          : registeredActions.length > 0 && <RadioGroup
            legend="Registered action"
            name={`registered-workflow-action-${step.id}`}
            value={selectedActionValue || null}
            options={[
              ...(!selectedActionCapability && step.action.name ? [{
                value: selectedActionValue,
                label: `Unavailable: ${step.action.name} · v${step.action.version}`,
                hint: 'This action version is not registered in this workspace.',
              }] : []),
              ...registeredActions.map((action) => ({
                value: workflowActionOptionValue(action),
                label: `${action.name} · v${action.version}`,
                hint: `Requires ${action.required_permission.resource} · ${action.required_permission.operation}${action.required_permission.owner_only ? ' · owner only' : ''}`,
              })),
            ]}
            onValueChange={(value) => {
              const capability = registeredActions.find((action) => workflowActionOptionValue(action) === value)
              if (!capability) return
              onChange(applyWorkflowActionCapability(step, capability))
              onInputDraftChange(step.id, '')
            }}
          />}
        {registeredActions.length === 0 && <p className="undakit-workflow-inspector__notice" role="status">No registered actions are available for this table.</p>}
        {selectedActionCapability && <div className="undakit-workflow-action-meta">
          <div className="undakit-workflow-action-meta__permission"><span>Permission</span><Badge variant="outline">{selectedActionCapability.required_permission.resource} · {selectedActionCapability.required_permission.operation}{selectedActionCapability.required_permission.owner_only ? ' · owner only' : ''}</Badge></div>
          <Accordion summary="View action schemas"><div className="undakit-workflow-schema"><p>Input · {selectedActionCapability.input_schema_ref.id} v{selectedActionCapability.input_schema_ref.version}</p><pre>{JSON.stringify(selectedActionCapability.input_definition ?? {}, null, 2)}</pre><p>Output · {selectedActionCapability.output_schema_ref.id} v{selectedActionCapability.output_schema_ref.version}</p><pre>{JSON.stringify(selectedActionCapability.output_definition ?? {}, null, 2)}</pre></div></Accordion>
        </div>}
        {step.kind === 'action' && hasSchemaDrivenInputs && <section className="undakit-workflow-inspector__section" aria-label="Action inputs">
          <div><h4>Set up this action</h4><p>Choose the values Undakit passes when this step runs.</p></div>
          {inputFields.map((field) => field.type === 'boolean'
            ? <div key={field.name} className="undakit-workflow-inspector__checkbox"><Checkbox id={`action-input-${step.id}-${field.name}`} checked={actionInput[field.name] === true} onChange={(event) => updateInput(field.name, event.target.checked)}>{`${field.name}${field.required ? ' · required' : ''}`}</Checkbox>{field.description && <p>{field.description}</p>}</div>
            : field.enumValues.length > 0 && field.enumValues.length <= 5
              ? <div key={field.name} className="undakit-workflow-enum"><RadioGroup legend={`${field.name}${field.required ? ' · required' : ''}`} name={`action-input-${step.id}-${field.name}`} options={field.enumValues.map((value) => ({ value, label: value }))} value={typeof actionInput[field.name] === 'string' ? actionInput[field.name] as string : null} onValueChange={(value) => updateInput(field.name, value)} />{field.description && <p>{field.description}</p>}</div>
              : <Field key={field.name} id={`action-input-${step.id}-${field.name}`} label={`${field.name}${field.required ? ' · required' : ''}`} hint={field.description || undefined}>
                {field.enumValues.length > 5
                  ? <SelectField id={`action-input-${step.id}-${field.name}`} value={String(actionInput[field.name] ?? '')} onChange={(event) => updateInput(field.name, event.target.value)}><option value="">Choose a value</option>{field.enumValues.map((value) => <option key={value} value={value}>{value}</option>)}</SelectField>
                  : <Input id={`action-input-${step.id}-${field.name}`} type={field.type === 'string' ? 'text' : 'number'} step={field.type === 'integer' ? 1 : 'any'} required={field.required} value={String(actionInput[field.name] ?? '')} onChange={(event) => updateInput(field.name, field.type === 'string' ? event.target.value : event.target.value === '' ? undefined : Number(event.target.value))} />}
              </Field>)}
        </section>}
      </section>}
      {step.kind === 'action' && step.action.name === 'email.send' && <div className="space-y-3 border-t pt-3">
        <p className="text-sm text-muted-foreground">Send a message using an email field from this record.</p>
        {emailFields.length === 0 ? <div className="space-y-2 rounded-md bg-amber-50 px-3 py-2 text-sm text-amber-900"><p>This table needs an Email field before you can choose a recipient.</p>{fields?.table && <Link className="inline-flex font-medium underline underline-offset-2" to="/workspace/admin/doctypes/$name" params={{ name: fields.table }}>Add an Email field</Link>}</div> : <label className="block space-y-1 text-xs text-muted-foreground">Send to<SelectField  value={String(actionInput.recipient_field || '')} onChange={(event) => updateInput('recipient_field', event.target.value)}><option value="">Choose an email field</option>{emailFields.map((field) => <option key={field.name} value={field.name}>{field.label || field.name}</option>)}</SelectField></label>}
        <label className="block space-y-1 text-xs text-muted-foreground">Subject<Input value={String(actionInput.subject || '')} onChange={(event) => updateInput('subject', event.target.value)} placeholder="A record needs your attention" /></label>
        <label className="block space-y-1 text-xs text-muted-foreground">Message<Textarea value={String(actionInput.message || '')} onChange={(event) => updateInput('message', event.target.value)} placeholder="Write a short email" /></label>
      </div>}
      {step.kind === 'action' && step.action.name === 'record.update_status' && <div className="space-y-3 border-t pt-3">
        <p className="text-sm text-muted-foreground">Move this record to a status in the selected table.</p>
        {transitions.length > 0 && <label className="block space-y-1 text-xs text-muted-foreground">Move records<SelectField  value={String(actionInput.transition_action || '')} onChange={(event) => { const transition = transitions.find((item) => item.action === event.target.value); updateInputs({ transition_action: event.target.value, state_field: fields?.state_field || '', initial_state: fields?.initial_state || '', from: transition?.from || '', to: transition?.to || '', allowed_roles: transition?.allowed ? transition.allowed.split(',').map((role) => role.trim()).filter(Boolean) : [], required_fields: transition?.required_fields || [] }) }}><option value="">Choose a transition</option>{transitions.map((transition) => <option key={`${transition.from}:${transition.action}`} value={transition.action}>{transition.from} → {transition.to}</option>)}</SelectField></label>}
        {transitions.length === 0 && <div className="space-y-2 rounded-md bg-amber-50 px-3 py-2 text-sm text-amber-900"><p>Define the first status change for this table. You can add more after publishing.</p>{fields?.table && <Link className="inline-flex font-medium underline underline-offset-2" to="/workspace/admin/doctypes/$name" params={{ name: fields.table }}>Review this table’s status field</Link>}</div>}
        <details className="undakit-workflow-disclosure" open={transitions.length === 0}><summary className="cursor-pointer text-sm font-medium">{transitions.length ? 'Add another status change' : 'Define a status change'}</summary><div className="mt-3 space-y-3">
          <p className="text-xs text-muted-foreground">This creates a governed transition. Direct edits to the status column stay blocked.</p>
          <label className="block space-y-1 text-xs text-muted-foreground">Status column<SelectField  value={String(actionInput.state_field || '')} onChange={(event) => { const nextField = statusFields.find((field) => field.name === event.target.value); const options = nextField?.options?.split(/[\n,]/).map((value) => value.trim()).filter(Boolean) ?? []; const first = options[0] || ''; const to = options[1] || ''; updateInputs({ state_field: event.target.value, initial_state: first, from: first, to, transition_action: to ? `Move to ${to}` : '' }) }}><option value="">Choose a status column</option>{statusFields.map((field) => <option key={field.name} value={field.name}>{field.label || field.name}</option>)}</SelectField></label>
          {statusField && statusOptions.length > 0 && <>
            <label className="block space-y-1 text-xs text-muted-foreground">Starting status<SelectField  value={String(actionInput.initial_state || '')} onChange={(event) => updateInput('initial_state', event.target.value)}><option value="">Choose a status</option>{statusOptions.map((value) => <option key={value} value={value}>{value}</option>)}</SelectField></label>
            <div className="grid grid-cols-2 gap-2"><label className="block space-y-1 text-xs text-muted-foreground">From<SelectField  value={String(actionInput.from || '')} onChange={(event) => updateInput('from', event.target.value)}><option value="">Choose status</option>{statusOptions.map((value) => <option key={value} value={value}>{value}</option>)}</SelectField></label><label className="block space-y-1 text-xs text-muted-foreground">To<SelectField  value={String(actionInput.to || '')} onChange={(event) => updateInput('to', event.target.value)}><option value="">Choose status</option>{statusOptions.map((value) => <option key={value} value={value}>{value}</option>)}</SelectField></label></div>
          </>}
          <label className="block space-y-1 text-xs text-muted-foreground">Transition name<Input value={String(actionInput.transition_action || '')} onChange={(event) => updateInput('transition_action', event.target.value)} placeholder="e.g. Submit for review" /></label>
          <label className="block space-y-1 text-xs text-muted-foreground">Allowed roles (optional)<Input value={Array.isArray(actionInput.allowed_roles) ? actionInput.allowed_roles.join(', ') : ''} onChange={(event) => updateInput('allowed_roles', event.target.value.split(',').map((role) => role.trim()).filter(Boolean))} placeholder="e.g. Manager, Administrator" /></label>
          <fieldset className="space-y-2"><legend className="text-xs font-medium text-muted-foreground">Required fields (optional)</legend><div className="max-h-28 space-y-2 overflow-y-auto rounded-md border p-2">{(fields?.fields || []).map((field) => { const required = Array.isArray(actionInput.required_fields) && actionInput.required_fields.includes(field.name); return <Checkbox key={field.name} checked={required} onChange={(event) => { const current = new Set(Array.isArray(actionInput.required_fields) ? actionInput.required_fields.map(String) : []); event.target.checked ? current.add(field.name) : current.delete(field.name); updateInput('required_fields', [...current]) }}>{field.label || field.name}</Checkbox> })}{!fields?.fields.length && <p className="text-xs text-muted-foreground">Choose a table to see its fields.</p>}</div></fieldset>
        </div></details>
        {transitions.find((transition) => transition.action === actionInput.transition_action)?.required_fields?.length ? <p className="text-xs text-muted-foreground">Before this runs, fill in: {transitions.find((transition) => transition.action === actionInput.transition_action)?.required_fields?.join(', ')}.</p> : null}
        <p className="text-xs text-muted-foreground">The Engine checks the current status, role, required fields, and transition rules when this step runs.</p>
      </div>}
      {step.kind === 'action' && !['email.send', 'record.update_status'].includes(step.action.name) && <p className="border-t pt-3 text-sm text-muted-foreground">Actions must be installed in this workspace before they can run. Ask your workspace admin if the action you need is missing.</p>}
      {step.kind === 'condition' && <div className="space-y-3 border-t pt-3">
        <p className="text-sm text-muted-foreground">Check a field on this record. Choose what happens for Yes and No on the canvas.</p>
        {conditionFields.length === 0 ? <p className="rounded-md bg-amber-50 px-3 py-2 text-sm text-amber-900">Choose a table first to see its fields.</p> : <>
          <label className="block space-y-1 text-xs text-muted-foreground">If<SelectField  value={step.condition.field?.field || ''} onChange={(event) => { const field = conditionFields.find((item) => item.name === event.target.value); updateCondition(event.target.value, 'equals', field?.type === 'Check' ? true : field && ['Int','Float','Currency','Percent'].includes(field.type) ? 0 : '') }}><option value="">Choose a field</option>{conditionFields.map((field) => <option key={field.name} value={field.name}>{field.label || field.name}</option>)}</SelectField></label>
          {step.condition.field && <>
            <label className="block space-y-1 text-xs text-muted-foreground">Condition<SelectField  value={step.condition.field.operator} onChange={(event) => updateCondition(step.condition.field!.field, event.target.value, step.condition.field!.value)}>{[['equals','is'],['not_equals','is not'],['greater_than','is greater than'],['at_least','is at least'],['less_than','is less than'],['at_most','is at most'],['is_empty','is empty'],['is_not_empty','is not empty']].map(([value,label]) => <option key={value} value={value}>{label}</option>)}</SelectField></label>
            {!['is_empty','is_not_empty'].includes(step.condition.field.operator) && <label className="block space-y-1 text-xs text-muted-foreground">Value{selectedConditionField?.options ? <SelectField  value={String(step.condition.field.value ?? '')} onChange={(event) => updateCondition(step.condition.field!.field, step.condition.field!.operator, event.target.value)}><option value="">Choose a value</option>{selectedConditionField.options.split(/[\n,]/).map((value) => value.trim()).filter(Boolean).map((value) => <option key={value} value={value}>{value}</option>)}</SelectField> : selectedConditionField?.type === 'Check' ? <SelectField  value={String(step.condition.field.value ?? '')} onChange={(event) => updateCondition(step.condition.field!.field, step.condition.field!.operator, event.target.value === 'true')}><option value="">Choose yes or no</option><option value="true">Yes</option><option value="false">No</option></SelectField> : <Input type={selectedConditionField && ['Int','Float','Currency','Percent'].includes(selectedConditionField.type) ? 'number' : 'text'} value={String(step.condition.field.value ?? '')} onChange={(event) => updateCondition(step.condition.field!.field, step.condition.field!.operator, selectedConditionField && ['Int','Float','Currency','Percent'].includes(selectedConditionField.type) ? Number(event.target.value) : event.target.value)} />}</label>}
          </>}
        </>}
      </div>}
      {step.kind === 'human' && <>
        <label className="block space-y-1 text-xs text-muted-foreground">Ask someone to<Input className="mt-1" value={step.human.request.title} onChange={(event) => onChange({ ...step, human: { ...step.human, request: { ...step.human.request, title: event.target.value } } })} placeholder="Review this request" /></label>
        <label className="block space-y-1 text-xs text-muted-foreground">Instructions<Textarea className="mt-1" value={step.human.request.message} onChange={(event) => onChange({ ...step, human: { ...step.human, request: { ...step.human.request, message: event.target.value } } })} placeholder="What should the reviewer check?" /></label>
        {approvalPolicies.length === 0 ? <p className="border-t pt-3 text-sm text-amber-800">No approval policy is enabled for this workspace. A Undakit administrator must register one; this editor cannot safely assign approvers.</p> : <label className="block space-y-1 text-xs text-muted-foreground">Approval policy<SelectField  value={step.human.request.policy_id || ''} onChange={(event) => onChange({ ...step, human: { ...step.human, request: { ...step.human.request, policy_id: event.target.value } } })}><option value="">Choose a policy</option>{approvalPolicies.map((policy) => <option key={policy} value={policy}>{policy.replaceAll('_', ' ')}</option>)}</SelectField></label>}
        <p className="text-xs text-muted-foreground">The policy selects reviewers. Request owners cannot approve their own requests. If the owner is the only eligible reviewer, this workflow waits and retries until another reviewer has the required access. Undakit rechecks current membership and access each time.</p>
        {selectedApprovalAvailability && !selectedApprovalAvailability.availability_known && <p className="rounded-md border border-amber-300 bg-amber-50 px-3 py-2 text-sm text-amber-900" role="status">Undakit could not check reviewer availability right now. It will check current access again when this workflow runs.</p>}
        {selectedApprovalAvailability?.availability_known && !selectedApprovalAvailability.eligible_reviewer_available && <p className="rounded-md border border-amber-300 bg-amber-50 px-3 py-2 text-sm text-amber-900" role="status">No active reviewer currently has the role and access required by this policy. Urgent requests may wait and retry until one is available. Add or enable a reviewer in <Link className="font-medium underline underline-offset-2" to="/workspace/admin/users">Team</Link> and <Link className="font-medium underline underline-offset-2" to="/workspace/admin/permissions">Access</Link>. The Engine checks the actual request owner and current access when each request starts.</p>}
        <details className="undakit-workflow-disclosure"><summary className="cursor-pointer text-sm font-medium">More approval options</summary><div className="mt-3 space-y-3"><label className="block space-y-1 text-xs text-muted-foreground">Due after (hours)<Input type="number" min={1} value={Math.round(step.human.request.due_after_seconds / 3600)} onChange={(event) => onChange({ ...step, human: { ...step.human, request: { ...step.human.request, due_after_seconds: Math.max(1, Number(event.target.value) || 1) * 3600 } } })} /></label><RouteSelect label="If no response" value={step.human.on_expired} steps={steps} onChange={(on_expired) => onChange({ ...step, human: { ...step.human, on_expired } })} /></div></details>
      </>}
      {step.kind === 'wait' && <><label className="block space-y-1 text-xs text-muted-foreground">Wait for<Input className="mt-1" value={step.wait.event_type || ''} onChange={(event) => onChange({ ...step, wait: { ...step.wait, event_type: event.target.value } })} placeholder="A reply or connected event" /></label><label className="block space-y-1 text-xs text-muted-foreground">Wait up to (hours)<Input className="mt-1" type="number" min={1} value={Math.round(step.wait.timeout_seconds / 3600)} onChange={(event) => onChange({ ...step, wait: { ...step.wait, timeout_seconds: Math.max(1, Number(event.target.value) || 1) * 3600 } })} /></label><p className="text-xs text-muted-foreground">Connect the two dots to choose what happens when the event arrives or time runs out.</p><details className="undakit-workflow-disclosure"><summary className="cursor-pointer text-sm font-medium">Advanced matching</summary><div className="mt-3"><label className="block space-y-1 text-xs text-muted-foreground">Match event using this field<Input value={step.wait.correlation_field || ''} onChange={(event) => onChange({ ...step, wait: { ...step.wait, correlation_field: event.target.value } })} placeholder="Optional" /></label></div></details></>}
      {step.kind === 'end' && <p className="text-sm text-muted-foreground">This is where this path finishes.</p>}
      <details className="undakit-workflow-disclosure"><summary className="cursor-pointer text-xs font-medium text-muted-foreground">Advanced settings</summary><div className="mt-3 space-y-3"><label className="block space-y-1 text-xs text-muted-foreground">Step ID<Input value={step.id} onChange={(event) => rename(event.target.value)} /></label>{step.kind === 'action' && !hasSchemaDrivenInputs && !['email.send', 'record.update_status'].includes(step.action.name) && <label className="block space-y-1 text-xs text-muted-foreground">Input values (JSON)<Textarea className="min-h-24 font-mono text-xs" value={inputDrafts[step.id] ?? JSON.stringify(step.action.input ?? {}, null, 2)} onChange={(event) => { onInputDraftChange(step.id, event.target.value); try { onChange({ ...step, action: { ...step.action, input: JSON.parse(event.target.value) } }) } catch { /* keep draft visible until valid JSON */ } }} /></label>}{step.kind === 'end' && <label className="block space-y-1 text-xs text-muted-foreground">Outcome label<Input value={step.end.outcome} onChange={(event) => onChange({ ...step, end: { outcome: event.target.value } })} /></label>}</div></details>
    </div>
  </aside>
}

export function WorkflowNodeEditor({ definition, fields, approvalPolicies = [], approvalAvailability = [], onChange, inputDrafts, onInputDraftChange }: {
  definition: WorkflowDefinition
  fields?: WorkflowTableCapability
  approvalPolicies?: string[]
  approvalAvailability?: { policy_id: string; availability_known: boolean; eligible_reviewer_available: boolean }[]
  onChange: (definition: WorkflowDefinition) => void
  inputDrafts: Record<string, string>
  onInputDraftChange: (stepID: string, value: string) => void
}) {
  const [compactLayout, setCompactLayout] = useState(() => typeof window !== 'undefined' && window.matchMedia('(max-width: 640px)').matches)
  const compactLayoutRef = useRef(compactLayout)
  const definitionRef = useRef(definition)
  definitionRef.current = definition
  const [selectedID, setSelectedID] = useState(definition.entry)
  const [positions, setPositions] = useState<Record<string, { x: number; y: number }>>(() => initialPositions(definition, compactLayout))
  const canvasRef = useRef<HTMLElement>(null)
  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const updateLayout = () => {
      const nextCompact = window.matchMedia('(max-width: 640px)').matches || window.matchMedia('(pointer: coarse)').matches
      if (compactLayoutRef.current === nextCompact) return
      compactLayoutRef.current = nextCompact
      setCompactLayout(nextCompact)
      setPositions(initialPositions(definitionRef.current, nextCompact))
    }
    const observer = new ResizeObserver(updateLayout)
    observer.observe(canvas)
    window.addEventListener('resize', updateLayout)
    return () => { observer.disconnect(); window.removeEventListener('resize', updateLayout) }
  }, [])
  const steps = definition.steps
  const selected = steps.find((step) => step.id === selectedID) || steps[0]
  const fallback = [...steps].reverse().find((step) => step.kind === 'end')?.id || ''
  const update = (next: StepDefinition) => onChange({ ...definition, steps: definition.steps.map((step) => step.id === next.id ? next : step) })
  const nodes = useMemo<(WorkflowNodeType | WorkflowStartNodeType)[]>(() => {
    const layout = initialPositions(definition, compactLayout)
    const entryPosition = positions[definition.entry] || layout[definition.entry] || { x: 80, y: 80 }
    return [
      { id: '__workflow_start__', type: 'workflowStart', position: compactLayout ? { x: entryPosition.x, y: entryPosition.y - 110 } : { x: entryPosition.x - 270, y: entryPosition.y + 20 }, data: { mobileLayout: compactLayout }, draggable: false, selectable: false },
      ...steps.map((step) => ({
        id: step.id,
        type: 'workflowStep' as const,
        position: positions[step.id] || layout[step.id] || { x: 80, y: 80 },
        data: { step, isEntry: step.id === definition.entry, mobileLayout: compactLayout },
        selected: step.id === selectedID,
      })),
    ]
  }, [definition, compactLayout, positions, selectedID, steps])
  const edges = useMemo<Edge[]>(() => [
    ...(steps.some((step) => step.id === definition.entry) ? [{ id: '__workflow_start__:start', source: '__workflow_start__', sourceHandle: 'start', target: definition.entry, type: 'smoothstep' as const, markerEnd: { type: MarkerType.ArrowClosed, color: 'var(--primary)' }, style: { stroke: 'var(--primary)', strokeWidth: 2 } }] : []),
    ...steps.flatMap((step) => stepRoutes(step).filter((route) => route.target && steps.some((target) => target.id === route.target)).map((route) => ({
    id: `${step.id}:${route.key}`,
    source: step.id,
    sourceHandle: route.key,
    target: route.target,
    type: 'smoothstep',
    label: route.label,
    markerEnd: { type: MarkerType.ArrowClosed, color: 'var(--primary)' },
    style: { stroke: 'var(--primary)', strokeWidth: 2 },
    labelStyle: { fill: 'var(--foreground)', fontWeight: 600, fontSize: 11 },
    labelBgStyle: { fill: 'var(--background)', fillOpacity: 0.95 },
    }))),
  ], [definition.entry, steps])

  const addStep = (kind: StepKind, position?: { x: number; y: number }) => {
    const step = makeStep(kind, steps.length + 1, fallback)
    const reroute = (current: StepDefinition): StepDefinition => {
      if (current.kind === 'action') return { ...current, action: { ...current.action, next: current.action.next === fallback ? step.id : current.action.next } }
      if (current.kind === 'condition') return { ...current, condition: { ...current.condition, if_true: current.condition.if_true === fallback ? step.id : current.condition.if_true, if_false: current.condition.if_false === fallback ? step.id : current.condition.if_false } }
      if (current.kind === 'human') return { ...current, human: { ...current.human, outcomes: Object.fromEntries(Object.entries(current.human.outcomes).map(([key, value]) => [key, value === fallback ? step.id : value])), on_expired: current.human.on_expired === fallback ? step.id : current.human.on_expired, on_cancelled: current.human.on_cancelled === fallback ? step.id : current.human.on_cancelled, on_stale: current.human.on_stale === fallback ? step.id : current.human.on_stale } }
      if (current.kind === 'wait') return { ...current, wait: { ...current.wait, on_event: current.wait.on_event === fallback ? step.id : current.wait.on_event, on_timeout: current.wait.on_timeout === fallback ? step.id : current.wait.on_timeout } }
      return current
    }
    const nextSteps = [...steps.map(reroute), step]
    const nextDefinition = { ...definition, entry: definition.entry === fallback ? step.id : definition.entry, steps: nextSteps }
    onChange(nextDefinition)
    const layout = initialPositions(nextDefinition, compactLayout)
    const entryPosition = layout[nextDefinition.entry] || { x: 80, y: 80 }
    const existingPositions = [...Object.entries(layout).filter(([id]) => id !== step.id).map(([, point]) => point), { x: entryPosition.x - 270, y: entryPosition.y + 20 }]
    const collides = position && existingPositions.some((point) => Math.abs(point.x - position.x) < 250 && Math.abs(point.y - position.y) < 130)
    setPositions({ ...layout, ...(position && !compactLayout && !collides ? { [step.id]: position } : {}) })
    setSelectedID(step.id)
  }

  const addStepFromPalette = (kind: StepKind) => {
    addStep(kind)
    if (window.matchMedia('(max-width: 640px)').matches) {
      const behavior = window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth'
      window.requestAnimationFrame(() => canvasRef.current?.scrollIntoView({ behavior, block: 'center' }))
    }
  }

  const rename = (oldID: string, newID: string) => {
    const mapID = (value: string) => value === oldID ? newID : value
    const next = steps.map((step): StepDefinition => {
      const id = mapID(step.id)
      switch (step.kind) {
        case 'action': return { ...step, id, action: { ...step.action, next: mapID(step.action.next) } }
        case 'condition': return { ...step, id, condition: { ...step.condition, if_true: mapID(step.condition.if_true), if_false: mapID(step.condition.if_false) } }
        case 'human': return { ...step, id, human: { ...step.human, on_expired: mapID(step.human.on_expired), on_cancelled: mapID(step.human.on_cancelled), on_stale: mapID(step.human.on_stale), outcomes: Object.fromEntries(Object.entries(step.human.outcomes).map(([key, target]) => [key, mapID(target)])) } }
        case 'wait': return { ...step, id, wait: { ...step.wait, on_event: mapID(step.wait.on_event || ''), on_timeout: mapID(step.wait.on_timeout) } }
        case 'end': return { ...step, id }
      }
    })
    onChange({ ...definition, entry: mapID(definition.entry), steps: next })
    setSelectedID(newID)
  }

  const remove = (id: string) => {
    const remaining = steps.filter((step) => step.id !== id)
    const unlink = (step: StepDefinition): StepDefinition => {
      if (step.kind === 'action') return { ...step, action: { ...step.action, next: step.action.next === id ? '' : step.action.next } }
      if (step.kind === 'condition') return { ...step, condition: { ...step.condition, if_true: step.condition.if_true === id ? '' : step.condition.if_true, if_false: step.condition.if_false === id ? '' : step.condition.if_false } }
      if (step.kind === 'human') return { ...step, human: { ...step.human, outcomes: Object.fromEntries(Object.entries(step.human.outcomes).map(([key, value]) => [key, value === id ? '' : value])), on_expired: step.human.on_expired === id ? '' : step.human.on_expired, on_cancelled: step.human.on_cancelled === id ? '' : step.human.on_cancelled, on_stale: step.human.on_stale === id ? '' : step.human.on_stale } }
      if (step.kind === 'wait') return { ...step, wait: { ...step.wait, on_event: step.wait.on_event === id ? '' : step.wait.on_event, on_timeout: step.wait.on_timeout === id ? '' : step.wait.on_timeout } }
      return step
    }
    onChange({ ...definition, entry: definition.entry === id ? remaining[0]?.id || '' : definition.entry, steps: remaining.map(unlink) })
    setPositions((previous) => { const next = { ...previous }; delete next[id]; return next })
    setSelectedID(remaining[0]?.id || '')
  }

  const connect = (connection: Connection) => {
    if (!connection.source || !connection.target) return
    if (connection.source === '__workflow_start__') {
      onChange({ ...definition, entry: connection.target })
      setSelectedID(connection.target)
      return
    }
    const source = steps.find((step) => step.id === connection.source)
    if (!source) return
    const route = connection.sourceHandle || 'next'
    const target = connection.target
    let next: StepDefinition
    switch (source.kind) {
      case 'action': next = { ...source, action: { ...source.action, next: target } }; break
      case 'condition': next = { ...source, condition: { ...source.condition, [route === 'if_false' ? 'if_false' : 'if_true']: target } }; break
      case 'human':
        if (route === 'on_expired' || route === 'on_cancelled' || route === 'on_stale') next = { ...source, human: { ...source.human, [route]: target } }
        else next = { ...source, human: { ...source.human, outcomes: { ...source.human.outcomes, [route]: target } } }
        break
      case 'wait': next = { ...source, wait: { ...source.wait, [route === 'on_timeout' ? 'on_timeout' : 'on_event']: target } }; break
      case 'end': return
    }
    update(next)
  }

  const disconnect = (edge: Edge) => {
    if (edge.source === '__workflow_start__') return
    const source = steps.find((step) => step.id === edge.source)
    if (!source) return
    if (source.kind === 'action') update({ ...source, action: { ...source.action, next: '' } })
    if (source.kind === 'condition') update({ ...source, condition: { ...source.condition, [edge.sourceHandle === 'if_false' ? 'if_false' : 'if_true']: '' } })
    if (source.kind === 'human' && edge.sourceHandle) {
      if (edge.sourceHandle === 'on_expired' || edge.sourceHandle === 'on_cancelled' || edge.sourceHandle === 'on_stale') update({ ...source, human: { ...source.human, [edge.sourceHandle]: '' } })
      else update({ ...source, human: { ...source.human, outcomes: { ...source.human.outcomes, [edge.sourceHandle]: '' } } })
    }
    if (source.kind === 'wait') update({ ...source, wait: { ...source.wait, [edge.sourceHandle === 'on_timeout' ? 'on_timeout' : 'on_event']: '' } })
  }

  const onNodeChanges = (changes: NodeChange<WorkflowNodeType | WorkflowStartNodeType>[]) => {
    const moved: [string, { x: number; y: number }][] = []
    for (const change of changes) {
      if (change.type === 'position' && change.position && change.id !== '__workflow_start__') moved.push([change.id, change.position])
    }
    if (moved.length) setPositions((previous) => Object.fromEntries([...Object.entries(previous), ...moved]))
  }

  const palette = [
    { kind: 'action' as const, label: 'Run an action', detail: 'Do something in Undakit or a service', icon: Send },
    { kind: 'condition' as const, label: 'Make a decision', detail: 'Choose a Yes or No path', icon: GitBranch },
    { kind: 'human' as const, label: 'Ask for approval', detail: 'Wait for someone to decide', icon: UserRoundCheck },
    { kind: 'wait' as const, label: 'Wait for an event', detail: 'Pause until something happens', icon: Clock3 },
    { kind: 'end' as const, label: 'Finish', detail: 'End this process', icon: Check },
  ]

  return <div className="undakit-workflow-builder grid items-start gap-4 xl:grid-cols-[minmax(0,1fr)_320px]">
    <aside className="undakit-workflow-palette xl:col-span-2" aria-label="Steps you can add">
      <div className="undakit-workflow-palette__heading"><div><h3>Add a step</h3><p>Click to add to your workflow</p></div><span className="undakit-workflow-palette__count">{steps.length}</span></div>
      <div className="undakit-workflow-palette__list grid grid-cols-2 gap-2 sm:grid-cols-3 xl:grid-cols-5">
        {palette.map(({ kind, label, detail, icon: Icon }) => <button key={kind} type="button" draggable={!compactLayout} onClick={() => addStepFromPalette(kind)} onDragStart={(event) => { event.dataTransfer.setData('application/x-undakit-workflow-step', kind); event.dataTransfer.effectAllowed = 'copy' }} className="undakit-workflow-palette__item group flex min-h-14 items-center gap-2 rounded-lg border bg-background p-2 text-left focus-visible:outline focus-visible:outline-2 focus-visible:outline-ring" aria-label={`Add ${label}`} title={`${detail}. Click to add or drag onto the canvas.`}>
          <span className={`undakit-workflow-palette__icon undakit-workflow-palette__icon--${kind}`}><Icon className="h-4 w-4" /></span><span className="min-w-0"><span className="undakit-workflow-palette__label">{label}</span><span className="undakit-workflow-palette__detail">{detail}</span></span>
        </button>)}
      </div>
    </aside>
    <div className="min-w-0 space-y-2">
      <section ref={canvasRef} className="undakit-workflow-canvas rounded-xl border bg-card" aria-label="Visual workflow canvas">
        <ReactFlowProvider><FlowGraph layoutKey={compactLayout} nodes={nodes} edges={edges} onSelect={setSelectedID} onNodesChange={onNodeChanges} onConnect={connect} onDeleteEdges={(deleted) => deleted.forEach(disconnect)} onDropStep={addStep} /></ReactFlowProvider>
      </section>
      <p className="undakit-workflow-canvas__hint"><ArrowDown aria-hidden="true" />Drag a step into the flow, or click a step type. Join the handles to connect steps.</p>
    </div>
    {selected ? <div className="undakit-workflow-inspector-wrap min-w-0 xl:sticky xl:top-4"><NodeInspector step={selected} steps={steps} fields={fields} approvalPolicies={approvalPolicies} approvalAvailability={approvalAvailability} onChange={update} inputDrafts={inputDrafts} onInputDraftChange={onInputDraftChange} onRename={rename} /><div className="undakit-workflow-inspector__footer"><Button type="button" variant="ghost" size="sm" onClick={() => remove(selected.id)}><Trash2 className="mr-2 h-4 w-4 text-destructive" />Remove step</Button></div></div> : <aside className="text-sm text-muted-foreground">Choose a step to edit its details.</aside>}
  </div>
}
