import { describe, expect, it } from 'vitest'
import { askAssistantStatus, type AskAssistantStatusInput } from './ask-assistant-status'

describe('askAssistantStatus', () => {
  it.each<{ name: string; input: AskAssistantStatusInput; want: { state: string; text: string } | null }>([
    { name: 'idle', input: { approvals: 0, pending: false, notice: null }, want: null },
    { name: 'waiting beats pending', input: { approvals: 1, pending: true, notice: null }, want: { state: 'waiting', text: 'Waiting for your approval' } },
    { name: 'thinking while the turn is in flight', input: { approvals: 0, pending: true, notice: null }, want: { state: 'thinking', text: 'Thinking…' } },
    { name: 'failure is an error', input: { approvals: 0, pending: false, notice: { kind: 'failed', message: 'x', code: null } }, want: { state: 'error', text: 'Something went wrong' } },
    { name: 'a finished action is done', input: { approvals: 0, pending: false, notice: { kind: 'done', action: 'listed 3 customers' } }, want: { state: 'done', text: 'Done' } },
    { name: 'a stop shows no status', input: { approvals: 0, pending: false, notice: { kind: 'stopped' } }, want: null },
  ])('$name', ({ input, want }) => {
    expect(askAssistantStatus(input)).toEqual(want)
  })
})
