import { describe, expect, it } from 'vitest'
import { KPI_GRID_CLASS, kpiChangeLine, kpiToneClass, splitValue } from './kpi-model'

describe('kpiChangeLine', () => {
  it.each([
    { percent: 11, text: '▲ 11.0% vs before', tone: 'up' },
    { percent: -7, text: '▼ 7.0% vs before', tone: 'down' },
    { percent: 2.66, text: '▲ 2.7% vs before', tone: 'up' },
    { percent: -12.6, text: '▼ 12.6% vs before', tone: 'down' },
  ])('$percent gives "$text" in $tone', ({ percent, text, tone }) => {
    expect(kpiChangeLine(percent, 'the period before')).toEqual({ text, tone })
  })

  it('names the comparison it is given', () => {
    expect(kpiChangeLine(5, 'last week').text).toBe('▲ 5.0% vs last week')
  })

  it('writes a count as the whole difference', () => {
    expect(kpiChangeLine(4, 'last Saturday', 'count')).toEqual({ text: '▲ 4 vs last Saturday', tone: 'up' })
    expect(kpiChangeLine(-2.6, 'last Saturday', 'count')).toEqual({ text: '▼ 3 vs last Saturday', tone: 'down' })
  })

  it('reads zero as no change: flat, no arrow, in every unit', () => {
    expect(kpiChangeLine(0, 'the period before')).toEqual({ text: 'No change vs before', tone: 'flat' })
    expect(kpiChangeLine(-0.04, 'the period before')).toEqual({ text: 'No change vs before', tone: 'flat' })
    expect(kpiChangeLine(0, 'last Sunday', 'count')).toEqual({ text: 'No change vs last Sunday', tone: 'flat' })
    expect(kpiChangeLine(0)).toEqual({ text: 'No change', tone: 'flat' })
  })

  it('leaves out the period words when there is no comparison', () => {
    expect(kpiChangeLine(1.6)).toEqual({ text: '▲ 1.6%', tone: 'up' })
  })
})

describe('KPI_GRID_CLASS', () => {
  it('is two tiles a row, and four once the container fits four 200 px tiles with their gaps', () => {
    expect(KPI_GRID_CLASS).toContain('grid-cols-2')
    expect(KPI_GRID_CLASS).toContain('@[830px]/kpi:grid-cols-4')
  })
})

describe('kpiToneClass', () => {
  it.each([
    { tone: 'up' as const, good: 'up' as const, cls: 'text-ws-success-ink' },
    { tone: 'down' as const, good: 'up' as const, cls: 'text-ws-red-ink' },
    { tone: 'flat' as const, good: 'up' as const, cls: 'text-ws-ink-3' },
    { tone: 'flat' as const, good: 'down' as const, cls: 'text-ws-ink-3' },
  ])('$tone against a $good good direction is $cls', ({ tone, good, cls }) => {
    expect(kpiToneClass({ text: '', tone }, good)).toBe(cls)
  })
})

describe('splitValue', () => {
  it.each([
    { value: 'KES 16,445', code: 'KES', number: '16,445' },
    { value: '38', code: null, number: '38' },
    { value: '—', code: null, number: '—' },
  ])('$value splits into code $code and number $number', ({ value, code, number }) => {
    expect(splitValue(value)).toEqual({ code, number })
  })
})
