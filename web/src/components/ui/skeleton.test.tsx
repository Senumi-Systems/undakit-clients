import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { Skeleton, SkeletonRows } from './skeleton'

describe('Skeleton', () => {
  it.each([
    { name: 'a bar uses the shimmer marker and is hidden from assistive tech', props: { className: 'h-5' }, has: ['data-skel=""', 'aria-hidden="true"', 'h-5'] },
    { name: 'a fixed width sets its width', props: { width: '40%' }, has: ['width:40%'] },
  ])('$name', ({ props, has }) => {
    const html = renderToStaticMarkup(<Skeleton {...props} />)
    for (const token of has) expect(html).toContain(token)
  })
})

describe('SkeletonRows', () => {
  it.each([
    { rows: 8, columns: 4, label: 'customers', bars: 8 * (4 + 1) },
    { rows: 3, columns: 2, label: 'approvals', bars: 3 * (2 + 1) },
  ])('$rows rows of $columns columns plus check box', ({ rows, columns, label, bars }) => {
    const html = renderToStaticMarkup(<SkeletonRows label={label} rows={rows} columns={columns} />)
    expect(html.match(/data-skel=""/g)?.length ?? 0).toBe(bars)
    expect(html).toContain(`aria-label="Loading ${label}…"`)
    expect(html).toContain('role="status"')
  })

  it('appears after 300 ms through a CSS delay, not a timer', () => {
    expect(renderToStaticMarkup(<SkeletonRows label="records" />)).toContain('ws-skel-show_1ms_linear_300ms_both')
  })
})
