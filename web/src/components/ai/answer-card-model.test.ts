import { describe, expect, it } from 'vitest'
import type { AnswerAction, AnswerCard } from '@/lib/api/ai-chat'
import { buildingLineOf, cardActions, canShareReport, changeTone, drillTargetOf, recordTitleOf, sparkBars, valueUnitOf, verifiedBadge } from './answer-card-model'

const meta = { period: '9 Nov – 15 Nov 2026', zone: 'Nairobi time', day_ends: 'days end 04:00', as_of: 'Data as of 19:14' }

function card(overrides: Partial<AnswerCard> = {}): AnswerCard {
  return { kind: 'number', label: 'Total sales · last week', verified: true, value: 'KES 112,480', meta, ...overrides }
}

const drill = { metric: 'sales.total', from: '2026-11-09', to: '2026-11-15' }

function action(kind: string, overrides: Partial<AnswerAction> = {}): AnswerAction {
  return { kind, label: kind, question: kind === 'see_records' ? drill : {}, ...overrides }
}

describe('cardActions', () => {
  it.each([
    { name: 'keeps the drill, save and pin buttons in the Engine order', kinds: ['see_records', 'save_as_report', 'pin_to_dashboard'], question: undefined, want: ['see_records', 'save_as_report', 'pin_to_dashboard'] },
    { name: 'shows Open in Insights first when the Engine gave it a question', kinds: ['open_in_insights', 'see_records'], question: undefined, want: ['open_in_insights', 'see_records'] },
    { name: 'leaves out Open in Insights with no question', kinds: ['open_in_insights'], question: 'nothing', want: [] },
    { name: 'leaves out a kind the UI does not draw', kinds: ['run_script'], question: undefined, want: [] },
    { name: 'leaves out a drill with no request', kinds: ['see_records'], question: 'nothing', want: [] },
    { name: 'shows nothing for a card without actions', kinds: undefined, question: undefined, want: [] },
  ])('$name', ({ kinds, question, want }) => {
    const actions = kinds?.map((kind) => action(kind, question === undefined ? {} : { question }))
    expect(cardActions(card({ actions })).map((item) => item.kind)).toEqual(want)
  })
})

describe('canShareReport', () => {
  it.each([
    { name: 'the administrator sees the shop choice', visibility: ['shop', 'private'], want: true },
    { name: 'anyone else saves Only me', visibility: ['private'], want: false },
    { name: 'a missing list shares nothing', visibility: undefined, want: false },
  ])('$name', ({ visibility, want }) => {
    expect(canShareReport(action('save_as_report', { visibility }))).toBe(want)
  })
})

describe('changeTone', () => {
  it.each([
    { change: '▲ 8.4% on the week before', want: 'up' },
    { change: '▼ 2.0% on the week before', want: 'down' },
    { change: '—', want: 'none' },
    { change: undefined, want: 'none' },
  ])('reads $change as $want', ({ change, want }) => {
    expect(changeTone(change)).toBe(want)
  })
})

describe('verifiedBadge', () => {
  it.each([
    { verified: true, text: 'Checked metric', tone: 'checked' },
    { verified: false, text: 'Not a checked metric', tone: 'unverified' },
  ])('verified $verified shows $text', ({ verified, text, tone }) => {
    expect(verifiedBadge(verified)).toEqual({ text, tone })
  })
})

describe('sparkBars', () => {
  it.each([
    { name: 'scales to the tallest day', values: ['50', '100'], want: [50, 100] },
    { name: 'draws no bar for a value that is not a number', values: ['—', '40'], want: [0, 100] },
    { name: 'draws nothing when every day is zero', values: ['0', '0'], want: [0, 0] },
    { name: 'an empty list has no bars', values: [], want: [] },
  ])('$name', ({ values, want }) => {
    expect(sparkBars(values)).toEqual(want)
  })
})

describe('valueUnitOf', () => {
  it.each([
    { unit: 'currency', want: 'money' },
    { unit: 'number', want: 'count' },
    { unit: undefined, want: 'count' },
  ])('unit $unit is $want, whatever the value text says', ({ unit, want }) => {
    expect(valueUnitOf(card({ unit, value: '38' }))).toBe(want)
  })
})

describe('drillTargetOf', () => {
  it('reads times in the zone the Engine gave the card', () => {
    const target = drillTargetOf(card({ meta: { ...meta, time_zone: 'Africa/Nairobi' } }), action('see_records', { question: drill }))
    expect(target?.timeZone).toBe('Africa/Nairobi')
  })
})

describe('recordTitleOf', () => {
  it.each([
    { label: 'Sales', want: 'Sales' },
    { label: 'stock moves', want: 'Stock moves' },
    { label: undefined, want: 'Records' },
  ])('label $label reads as $want', ({ label, want }) => {
    expect(recordTitleOf(card({ record_type_label: label }))).toBe(want)
  })
})

describe('buildingLineOf', () => {
  it.each([
    { name: 'prints the Engine progress as a whole percent', progress: 0.42, change: undefined, want: 'Still building history: 42% done' },
    { name: 'falls back to the Engine line without a progress', progress: undefined, change: 'Still building history: 42% done', want: 'Still building history: 42% done' },
  ])('$name', ({ progress, change, want }) => {
    expect(buildingLineOf(card({ kind: 'building', progress, change }))).toBe(want)
  })
})
