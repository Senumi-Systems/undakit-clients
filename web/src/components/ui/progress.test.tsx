import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { Progress } from './progress'

describe('Progress', () => {
  it.each([
    { name: 'half way', value: 50, max: 100, fill: 'scaleX(0.5)', text: '50%' },
    { name: 'count of rows', value: 3, max: 8, fill: 'scaleX(0.375)', text: '3 of 8 records', valueText: '3 of 8 records' },
    { name: 'past the end is clamped', value: 150, max: 100, fill: 'scaleX(1)', text: '100%' },
    { name: 'zero max draws nothing', value: 5, max: 0, fill: 'scaleX(0)', text: '0%' },
  ])('$name', ({ value, max, fill, text, valueText }) => {
    const html = renderToStaticMarkup(<Progress label="Installing Sales" value={value} max={max} valueText={valueText} />)
    expect(html).toContain(fill)
    expect(html).toContain(text)
    expect(html).toContain('role="progressbar"')
    expect(html).toContain(`aria-valuenow="${value}"`)
    expect(html).toContain(`aria-valuemax="${max}"`)
    expect(html).toContain('aria-label="Installing Sales"')
  })

  it.each([
    { size: 'sm' as const, cls: 'h-1.5' },
    { size: 'lg' as const, cls: 'h-2' },
  ])('$size is $cls tall', ({ size, cls }) => {
    expect(renderToStaticMarkup(<Progress label="x" value={1} size={size} />)).toContain(cls)
  })

  it('shows the note under the bar', () => {
    const html = renderToStaticMarkup(<Progress label="Importing" value={1} note="You can leave this page." />)
    expect(html).toContain('You can leave this page.')
  })

  it('indeterminate work has no value to report and says it is working', () => {
    const html = renderToStaticMarkup(<Progress label="Importing 214 rows" value={0} indeterminate />)
    expect(html).not.toContain('aria-valuenow')
    expect(html).not.toContain('aria-valuemax')
    expect(html).toContain('aria-valuetext="Working"')
    expect(html).toContain('animate-pulse')
  })
})
