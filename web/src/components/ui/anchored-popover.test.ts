import { describe, expect, it } from 'vitest'
import { placePopover, type AnchorBox } from './anchored-popover'

const viewport = { width: 1280, height: 800 }
const at = (top: number, left: number, width = 200, height = 36): AnchorBox => ({ top, left, width, bottom: top + height })

describe('placePopover', () => {
  it.each([
    { name: 'opens below the anchor when there is room', anchor: at(100, 300), size: { width: 320, height: 380 }, want: { top: 140, maxHeight: 652 } },
    { name: 'flips above when there is no room below', anchor: at(640, 300), size: { width: 320, height: 380 }, want: { bottom: 164, maxHeight: 628 } },
    { name: 'stays below when neither side fits and below is larger', anchor: at(20, 300), size: { width: 320, height: 900 }, want: { top: 60, maxHeight: 732 } },
  ])('$name', ({ anchor, size, want }) => {
    const placed = placePopover(anchor, size, viewport)
    expect(placed.top).toBe(want.top)
    expect(placed.bottom).toBe(want.bottom)
    expect(placed.maxHeight).toBe(want.maxHeight)
  })

  it.each([
    { name: 'keeps the left edge inside the viewport', anchor: at(100, -40), want: 8 },
    { name: 'keeps the right edge inside the viewport', anchor: at(100, 1200), want: 1280 - 320 - 8 },
    { name: 'keeps a normal anchor where it is', anchor: at(100, 500), want: 500 },
  ])('$name', ({ anchor, want }) => {
    expect(placePopover(anchor, { width: 320, height: 100 }, viewport).left).toBe(want)
  })

  it('is no wider than the viewport allows', () => {
    expect(placePopover(at(100, 0), { width: 320, height: 100 }, { width: 300, height: 800 }).width).toBe(284)
  })

  it.each([
    { name: 'above: sits above the anchor with the given gap', opts: { above: true, gap: 8 }, anchor: at(400, 300), want: { bottom: 800 - 400 + 8, top: undefined } },
    { name: 'above: falls back below when there is no room above', opts: { above: true, gap: 8 }, anchor: at(10, 300), want: { top: 54, bottom: undefined } },
  ])('$name', ({ opts, anchor, want }) => {
    const placed = placePopover(anchor, { width: 120, height: 60 }, viewport, opts)
    expect(placed.bottom).toBe(want.bottom)
    expect(placed.top).toBe(want.top)
  })

  it('centre: centres the popover on the anchor, clamped to the viewport', () => {
    expect(placePopover(at(100, 300, 200), { width: 100, height: 20 }, viewport, { center: true }).left).toBe(350)
    expect(placePopover(at(100, 0, 20), { width: 100, height: 20 }, viewport, { center: true }).left).toBe(8)
  })
})
