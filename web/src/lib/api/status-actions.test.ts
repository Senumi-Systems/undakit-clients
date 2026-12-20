import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { Workflow } from '@/types/undakit'
import { moveRecordStatus, NoStatusActionError, statusActionBetween } from './status-actions'

const post = vi.hoisted(() => vi.fn())
vi.mock('./client', () => ({ api: { post } }))

const workflow: Workflow = {
  state_field: 'status',
  states: [],
  transitions: [
    { action: 'Start cooking', from: 'New', to: 'Preparing', allowed: '', require_fields: [] },
    { action: 'Serve', from: 'Preparing', to: 'Served', allowed: '', require_fields: [] },
  ],
}

describe('statusActionBetween', () => {
  it.each([
    ['New', 'Preparing', 'Start cooking'],
    ['Preparing', 'Served', 'Serve'],
    ['Served', 'Preparing', undefined],
  ])('%s -> %s is %s', (from, to, action) => {
    expect(statusActionBetween(workflow, from, to)?.action).toBe(action)
  })
})

describe('moveRecordStatus', () => {
  beforeEach(() => { post.mockReset() })

  it('runs the configured status action and returns the moved record', async () => {
    post.mockResolvedValue({ document: { name: 'KO-1', status: 'Preparing' } })
    const doc = await moveRecordStatus({ doctype: 'Kitchen Order', name: 'KO-1', workflow, from: 'New', to: 'Preparing', createKey: () => 'k1' })
    expect(post).toHaveBeenCalledWith('/api/v1/kernel/workflow.status_transition', {
      idempotency_key: 'k1',
      payload: { doctype: 'Kitchen Order', name: 'KO-1', action: 'Start cooking' },
    })
    expect(doc).toEqual({ name: 'KO-1', status: 'Preparing' })
  })

  it('refuses a move no action allows, in plain words', async () => {
    await expect(moveRecordStatus({ doctype: 'Kitchen Order', name: 'KO-1', workflow, from: 'Served', to: 'New' })).rejects.toThrow(NoStatusActionError)
    expect(post).not.toHaveBeenCalled()
  })
})
