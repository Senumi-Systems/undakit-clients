import type { AssignmentView, RequestView, ResponseKind } from '@/generated/engine-v2'

// The assignment this user holds that allows the response: the one a decision is recorded against.
export function pendingAssignment(request: RequestView, response: ResponseKind): AssignmentView | undefined {
  return request.assignments.find((item) => item.status === 'pending' && item.allowed_responses.includes(response))
}

// "joseph.kariuki" -> "Joseph": the first name used in result lines.
export function firstName(requester: string): string {
  const word = requester.split(/[\s._-]+/).find((part) => part.length > 0) ?? requester
  return word.charAt(0).toUpperCase() + word.slice(1)
}

// The result line after a decision, in the words the design draws.
export function approvalResult(outcome: 'approved' | 'rejected', title: string, requester: string): string {
  const who = firstName(requester)
  return outcome === 'approved' ? `Approved ${title}. ${who} is told on WhatsApp.` : `Rejected ${title}. ${who} sees your reason.`
}

// The count in the header and the sidebar. The inbox returns one page, so "25+" means there are more.
export function waitingLabel(count: number, hasMore: boolean): string {
  return hasMore ? `${count}+` : String(count)
}
