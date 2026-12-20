import { describe, expect, it } from 'vitest'
import type { RequestView, ResponseKind } from '@/generated/engine-v2'
import { approvalResult, firstName, pendingAssignment, waitingLabel } from './approval-model'

const request = (assignments: Array<{ status?: string; allowed_responses: string[] }>) => ({
  assignments: assignments.map((item, index) => ({
    id: `ASG-${index}`,
    stage: 1,
    assignee: { id: 'u', kind: 'user' },
    status: item.status ?? 'pending',
    allowed_responses: item.allowed_responses as ResponseKind[],
  })),
}) as unknown as RequestView

describe('pendingAssignment', () => {
  it.each([
    ['a pending assignment that allows approve', [{ allowed_responses: ['approve', 'reject'] }], 'approve', 'ASG-0'],
    ['skips an assignment that is already resolved', [{ status: 'resolved', allowed_responses: ['approve'] }, { allowed_responses: ['approve'] }], 'approve', 'ASG-1'],
    ['nothing when no assignment allows the response', [{ allowed_responses: ['acknowledge'] }], 'reject', undefined],
  ])('%s', (_case, assignments, response, expected) => {
    expect(pendingAssignment(request(assignments), response as ResponseKind)?.id).toBe(expected)
  })
})

describe('firstName', () => {
  it.each([
    ['joseph.kariuki', 'Joseph'],
    ['Amina Wanjiru', 'Amina'],
    ['grace_wanjiku', 'Grace'],
    ['', ''],
  ])('%j reads as %j', (requester, expected) => {
    expect(firstName(requester)).toBe(expected)
  })
})

describe('approvalResult', () => {
  it.each([
    ['approved', 'Credit limit raise', 'joseph.kariuki', 'Approved Credit limit raise. Joseph is told on WhatsApp.'],
    ['rejected', 'Refund for Peter Mwangi', 'grace.wanjiku', 'Rejected Refund for Peter Mwangi. Grace sees your reason.'],
  ] as const)('%s', (outcome, title, requester, expected) => {
    expect(approvalResult(outcome, title, requester)).toBe(expected)
  })
})

describe('waitingLabel', () => {
  it.each([[0, false, '0'], [4, false, '4'], [25, true, '25+']])('count %i, more %s -> %s', (count, hasMore, expected) => {
    expect(waitingLabel(count, hasMore)).toBe(expected)
  })
})
