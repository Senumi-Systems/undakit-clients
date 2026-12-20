import { describe, expect, it } from 'vitest'
import type { AIRun } from '@/lib/api/ai-chat'
import { activityTime, runStatusState, runToActivityEntry } from './agent-activity-model'

const now = new Date(2026, 11, 1, 15, 30)

describe('runStatusState', () => {
  it.each([
    { status: 'planning', state: 'planning' },
    { status: 'in_progress', state: 'running' },
    { status: 'pending_approval', state: 'waiting' },
    { status: 'partial', state: 'handed' },
    { status: 'completed', state: 'done' },
    { status: 'failed', state: 'error' },
    { status: 'cancelled', state: 'handed' },
    { status: 'something_new', state: 'event' },
  ])('maps $status to $state', ({ status, state }) => {
    expect(runStatusState(status)).toBe(state)
  })
})

describe('activityTime', () => {
  it.each([
    { name: 'today', iso: new Date(2026, 11, 1, 9, 5).toISOString(), text: '09:05' },
    { name: 'yesterday', iso: new Date(2026, 10, 30, 23, 59).toISOString(), text: 'Yesterday' },
  ])('shows $name as $text', ({ iso, text }) => {
    expect(activityTime(iso, now)).toBe(text)
  })

  it('shows an older run as a short date', () => {
    const text = activityTime(new Date(2026, 10, 20, 12).toISOString(), now)
    expect(text).toMatch(/20/)
    expect(text).not.toMatch(/:/)
  })
})

describe('runToActivityEntry', () => {
  it.each([
    ['cancelled', 'Stopped'],
    ['partial', 'Handed back to you'],
    ['pending_approval', 'Waiting for approval'],
    ['failed', 'Failed'],
  ])('says a %s run is %s', (status, words) => {
    expect(runToActivityEntry({ id: 'R', status, created_at: new Date().toISOString(), completed_at: null, cancelled_at: null, summary: 's', asked_by: '', approved_by: [] }).status).toBe(words)
  })

  const run: AIRun = {
    id: 'R1',
    status: 'completed',
    created_at: new Date(2026, 11, 1, 11, 42).toISOString(),
    completed_at: null,
    cancelled_at: null,
    summary: 'Sent 11 reminders, 3 by SMS',
    asked_by: 'usr_1',
    approved_by: ['usr_1', 'usr_2'],
  }

  it('maps a run to a row: time, state, summary and approvers by name', () => {
    expect(runToActivityEntry(run, now, new Map([['usr_1', 'Amina W.'], ['usr_2', 'Joseph K.']]))).toEqual({
      id: 'R1',
      time: '11:42',
      state: 'done',
      what: 'Sent 11 reminders, 3 by SMS',
      status: 'Done',
      approvedBy: 'Amina W., Joseph K.',
    })
  })

  it('shows an approver id when the directory has no name for it', () => {
    expect(runToActivityEntry(run, now, new Map([['usr_1', 'Amina W.']])).approvedBy).toBe('Amina W., usr_2')
  })

  it('leaves out approvers when none, and names the state when there is no summary', () => {
    const entry = runToActivityEntry({ ...run, status: 'failed', summary: '', approved_by: [], asked_by: '' }, now)
    expect(entry.approvedBy).toBeUndefined()
    expect(entry.what).toBe('Something went wrong')
  })
})
