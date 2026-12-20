// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { createMemoryHistory, createRootRoute, createRouter, RouterProvider } from '@tanstack/react-router'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { StepDefinition } from '@/generated/engine-v2'
import type { WorkflowTableCapability } from '@/lib/api/workflows'
import { NodeInspector } from './workflow-node-editor'

const step: StepDefinition = {
  id: 'assign', kind: 'action',
  action: { name: 'request.assign', version: 2, input_schema: 'request.assign.input', input: {}, next: 'done' },
}

const fields: WorkflowTableCapability = {
  table: 'Service Request', state_field: 'status', initial_state: 'Submitted',
  triggers: ['record.created'], fields: [],
  actions: [{
    name: 'request.assign', version: 2, class: 'external', input_schema: 'request.assign.input',
    input_schema_ref: { id: 'request.assign.input', version: 2 },
    input_definition: {
      type: 'object', required: ['assignee_id'],
      properties: {
        assignee_id: { type: 'string', description: 'Person responsible for the request' },
        priority: { type: 'string', enum: ['normal', 'urgent'] },
        notify: { type: 'boolean' },
      },
    },
    output_schema_ref: { id: 'request.assign.output', version: 1 },
    output_definition: { type: 'object', properties: { assigned: { type: 'boolean' } } },
    required_permission: { resource: 'Service Request', operation: 'assign' },
  }],
  approval_policies: [], transitions: [],
}

afterEach(cleanup)

describe('registered action editor', () => {
  it('renders permission and schema-driven controls and saves typed input values', () => {
    const onChange = vi.fn()
    render(<NodeInspector
      step={step} steps={[step]} fields={fields} approvalPolicies={[]}
      onChange={onChange} inputDrafts={{}} onInputDraftChange={vi.fn()} onRename={vi.fn()}
    />)

    const permission = document.querySelector('.undakit-workflow-action-meta__permission')
    expect(permission?.textContent).toContain('Service Request')
    expect(permission?.textContent).toContain('assign')
    expect(screen.getByText('assignee_id · required')).toBeTruthy()
    expect(screen.getByText('priority')).toBeTruthy()
    expect(screen.getByText('notify')).toBeTruthy()
    expect(screen.queryByText('Input values (JSON)')).toBeNull()

    fireEvent.change(screen.getByLabelText('assignee_id · required'), { target: { value: 'agent-1' } })
    expect(onChange).toHaveBeenCalledWith({ ...step, action: { ...step.action, input: { assignee_id: 'agent-1' } } })
    fireEvent.click(screen.getByLabelText('urgent'))
    expect(onChange).toHaveBeenLastCalledWith({ ...step, action: { ...step.action, input: { priority: 'urgent' } } })
  })

  it('shows a short action list as permission-aware radio choices', () => {
    const onChange = vi.fn()
    const notify = {
      ...fields.actions[0]!,
      name: 'notification.send',
      version: 1,
      input_schema: 'undakit.notification.send',
      input_schema_ref: { id: 'undakit.notification.send', version: 1 },
      output_schema_ref: { id: 'undakit.notification.send.result', version: 1 },
      required_permission: { resource: 'workflow.notification', operation: 'submit' },
    }
    render(<NodeInspector
      step={step} steps={[step]} fields={{ ...fields, actions: [...fields.actions, notify] }} approvalPolicies={[]}
      onChange={onChange} inputDrafts={{}} onInputDraftChange={vi.fn()} onRename={vi.fn()}
    />)

    expect(screen.getByRole('group', { name: 'Registered action' })).toBeTruthy()
    const option = screen.getByRole('radio', { name: /notification\.send · v1/ })
    expect(option.parentElement?.textContent).toContain('workflow.notification · submit')
    fireEvent.click(option)
    expect(onChange).toHaveBeenCalledWith({ ...step, action: {
      ...step.action,
      name: 'notification.send', version: 1, input_schema: 'undakit.notification.send', input: {},
    } })
  })
})

describe('approval reviewer availability', () => {
  it('warns when no eligible reviewer other than the author is currently available', async () => {
    const approval: StepDefinition = {
      id: 'manager-approval', kind: 'human',
      human: {
        request: {
          kind: 'approval', subject: 'instance_subject', title: 'Approve urgent work',
          message: 'Review this request.', policy_id: 'service-request-urgent-approval-v1', due_after_seconds: 86400,
        },
        outcomes: { approve: 'done', reject: 'done', return_for_changes: 'done' },
        on_expired: 'done', on_cancelled: 'done', on_stale: 'done',
      },
    }
    const router = createRouter({
      routeTree: createRootRoute({ component: () => <NodeInspector
        step={approval} steps={[approval]} fields={fields}
        approvalPolicies={['service-request-urgent-approval-v1']}
        approvalAvailability={[{ policy_id: 'service-request-urgent-approval-v1', availability_known: true, eligible_reviewer_available: false }]}
        onChange={vi.fn()} inputDrafts={{}} onInputDraftChange={vi.fn()} onRename={vi.fn()}
      /> }),
      history: createMemoryHistory({ initialEntries: ['/'] }),
    })
    render(<RouterProvider router={router} />)

    const warning = await screen.findByRole('status')
    expect(warning.textContent).toContain('No active reviewer currently has the role and access required by this policy')
    expect(document.body.textContent).toContain('If the owner is the only eligible reviewer, this workflow waits and retries until another reviewer has the required access')
    expect(warning.textContent).toContain('Team')
    expect(warning.textContent).toContain('Access')
    expect(screen.getByRole('link', { name: 'Team' }).getAttribute('href')).toBe('/workspace/admin/users')
    expect(screen.getByRole('link', { name: 'Access' }).getAttribute('href')).toBe('/workspace/admin/permissions')
  })
})
