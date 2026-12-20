import { describe, expect, it } from 'vitest'
import { statusTone } from './status-tone'

const workflow = {
  states: [
    { state: 'Paid', doc_status: 1, allow_edit: '', style: 'success' as const },
    { state: 'Due soon', doc_status: 1, allow_edit: '', style: 'warning' as const },
    { state: 'Cancelled', doc_status: 2, allow_edit: '', style: 'danger' as const },
    { state: 'Parked', doc_status: 0, allow_edit: '', style: 'default' as const },
    { state: 'Review', doc_status: 0, allow_edit: '', style: 'blue' as unknown as 'info' },
  ],
}

describe('statusTone', () => {
  it.each([
    { name: 'config success style', value: 'Paid', source: { workflow }, want: 'success' },
    { name: 'config warning style', value: 'Due soon', source: { workflow }, want: 'warning' },
    { name: 'config danger style', value: 'Cancelled', source: { workflow, docStatus: 0 }, want: 'danger' },
    { name: 'config default style is neutral even when doc_status says submitted', value: 'Parked', source: { workflow, docStatus: 1 }, want: 'neutral' },
    { name: 'common colour name maps to a tone', value: 'Review', source: { workflow }, want: 'info' },
    { name: 'no config: draft doc_status is neutral', value: null, source: { docStatus: 0 }, want: 'neutral' },
    { name: 'no config: submitted doc_status is info', value: null, source: { docStatus: 1 }, want: 'info' },
    { name: 'no config: cancelled doc_status is danger', value: null, source: { docStatus: 2 }, want: 'danger' },
    { name: 'unknown value with no config falls back to doc_status', value: 'Anything', source: { workflow, docStatus: 1 }, want: 'info' },
    { name: 'nothing known is neutral', value: 'Anything', source: {}, want: 'neutral' },
  ])('$name', ({ value, source, want }) => {
    expect(statusTone(value, source)).toBe(want)
  })
})
