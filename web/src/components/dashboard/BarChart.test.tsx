import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { BarChart } from './BarChart'

const rects = (markup: string) => [...markup.matchAll(/<rect [^>]*>/g)].map((match) => match[0])
const heightOf = (rect: string) => Number(/ height="([^"]+)"/.exec(rect)?.[1])
const names = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']

describe('BarChart bars', () => {
  it.each([1, 3, 7])('draws one bar per row for %i rows', (count) => {
    const markup = renderToStaticMarkup(<BarChart label="Sales" categories={names.slice(0, count)} values={names.slice(0, count).map(() => 1)} />)
    expect(rects(markup)).toHaveLength(count)
  })

  it('lays 7 rows out like the design: width 26, step 39, first bar at x 8', () => {
    const list = rects(renderToStaticMarkup(<BarChart label="Sales" categories={names} values={names.map(() => 1)} />))
    expect(list.map((rect) => Number(/ x="([^"]+)"/.exec(rect)?.[1]))).toEqual([8, 47, 86, 125, 164, 203, 242])
    expect(list.every((rect) => / width="26"/.test(rect))).toBe(true)
  })

  it.each([
    ['7 rows', names, [1, 2, 3, 4, 5, 6, 7]],
    ['2 rows', ['A', 'B'], [5, 9]],
  ])('accents only the last bar (%s)', (_, categories, values) => {
    const list = rects(renderToStaticMarkup(<BarChart label="Sales" categories={categories} values={values} />))
    list.forEach((rect, index) => {
      const accent = index === list.length - 1
      expect(rect).toContain(accent ? 'fill:var(--ws-accent)' : 'fill:var(--ws-line-strong)')
    })
  })

  it.each([
    ['the max is the full plot height', [2, 8, 4], 1, 92],
    ['a half value is half height', [2, 8, 4], 0, 23],
    ['a single value fills the plot', [5], 0, 92],
  ])('scales heights: %s', (_, values, index, expected) => {
    const list = rects(renderToStaticMarkup(<BarChart label="Sales" categories={names.slice(0, values.length)} values={values} />))
    expect(heightOf(list[index])).toBe(expected)
  })

  it.each([
    ['null', [null, 5]],
    ['NaN', [Number.NaN, 5]],
  ])('draws a 0-height bar for %s', (_, values) => {
    const list = rects(renderToStaticMarkup(<BarChart label="Sales" categories={['A', 'B']} values={values} />))
    expect(heightOf(list[0])).toBe(0)
    expect(heightOf(list[1])).toBe(92)
  })

  it.each([
    ['names the highest bar', ['Mon', 'Tue', 'Wed'], [3, 9, 4], 'Sales, highest Tue at 9'],
    ['falls back to the label when no value is numeric', ['Mon'], [null], 'Sales'],
    ['reads an ISO date as a readable day', ['2026-11-16', '2026-11-22'], [3, 9], `Sales, highest ${readableDay(22)} at 9`],
    ['reads an ISO date with time as a readable day', ['2026-11-16', '2026-11-22T10:00:00Z'], [3, 9], `Sales, highest ${readableDay(22)} at 9`],
  ])('aria-label %s', (_, categories, values, expected) => {
    const markup = renderToStaticMarkup(<BarChart label="Sales" categories={categories} values={values} />)
    expect(markup).toContain(`role="img" aria-label="${expected}"`)
  })

  it.each([
    ['a single word', ['Revenue'], ['Rev']],
    ['a short word', ['Mo'], ['Mo']],
    ['an invalid ISO date', ['2026-13-45'], ['202']],
  ])('keeps the three-character label for %s', (_, categories, expected) => {
    expect(axisLabels(renderToStaticMarkup(<BarChart label="Sales" categories={categories} values={categories.map(() => 1)} />))).toEqual(expected)
  })

  it.each([
    ['a date', [day(16)], [weekday(16)]],
    ['a date with a UTC time', ['2026-11-16T09:30:00Z'], [weekday(16)]],
    ['a date with a space and time', ['2026-11-16 09:30'], [weekday(16)]],
    ['seven rows of dates', week.map(day), week.map(weekday)],
    ['eight rows of dates', [...week.map(day), day(23)], ['16', '17', '18', '19', '20', '21', '22', '23']],
  ])('labels %s by weekday for up to seven rows, else day of month', (_, categories, expected) => {
    expect(axisLabels(renderToStaticMarkup(<BarChart label="Sales" categories={categories} values={categories.map(() => 1)} />))).toEqual(expected)
  })

  it('reads an ISO date as a local day, so the 1st does not shift to the 31st', () => {
    expect(axisLabels(renderToStaticMarkup(<BarChart label="Sales" categories={[day(1)]} values={[1]} />))).toEqual([weekday(1)])
  })
})

const week = [16, 17, 18, 19, 20, 21, 22]
const day = (date: number) => `2026-11-${String(date).padStart(2, '0')}`
const weekday = (date: number) => new Intl.DateTimeFormat(undefined, { weekday: 'narrow' }).format(new Date(2026, 10, date))
const readableDay = (date: number) => new Intl.DateTimeFormat(undefined, { weekday: 'long', day: 'numeric', month: 'short' }).format(new Date(2026, 10, date))
const axisLabels = (markup: string) => [...markup.matchAll(/<text [^>]*>([^<]*)<\/text>/g)].map((match) => match[1])
