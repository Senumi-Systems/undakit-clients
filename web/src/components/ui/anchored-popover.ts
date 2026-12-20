import { useCallback, useEffect, useRef, type RefObject } from 'react'
import { isPhoneLayout } from '@/lib/phone-view'

// Popovers that float over the page (date picker, combobox list). They are drawn in
// a portal with position: fixed, so table cells, the record panel and overflow
// containers never clip them. A popover that has its own phone layout (the
// generic Popover draws a bottom sheet at 760 px and below) opts in with
// phoneSheet; every other popover stays anchored to its field on phones too.

export interface AnchorBox {
  top: number
  bottom: number
  left: number
  width: number
}

export interface PopoverSize {
  width: number
  height: number
}

export interface Viewport {
  width: number
  height: number
}

export interface Placement {
  left: number
  width: number
  /** Set when the popover opens below the anchor. */
  top?: number
  /** Set when it flips above: distance from the bottom of the viewport. */
  bottom?: number
  maxHeight: number
}

const EDGE = 8
const GAP = 4

export interface PlaceOptions {
  /** Prefer above the anchor (tooltips). Falls back to below when there is no room above. */
  above?: boolean
  /** Centre on the anchor instead of starting at its left edge. */
  center?: boolean
  /** Distance from the anchor in px. Default 4. */
  gap?: number
}

// Where a popover goes: below the anchor, or above it when there is no room below
// and more room above. It stays inside the viewport horizontally, and is at most as
// tall as the room it is given.
export function placePopover(anchor: AnchorBox, size: PopoverSize, viewport: Viewport, opts: PlaceOptions = {}): Placement {
  const gap = opts.gap ?? GAP
  const width = Math.min(size.width, viewport.width - EDGE * 2)
  const start = opts.center ? anchor.left + (anchor.width - width) / 2 : anchor.left
  const left = Math.max(EDGE, Math.min(start, viewport.width - width - EDGE))
  const below = viewport.height - anchor.bottom - gap - EDGE
  const above = anchor.top - gap - EDGE
  if (!(opts.above && size.height <= above) && (size.height <= below || below >= above)) {
    return { left, width, top: anchor.bottom + gap, maxHeight: below }
  }
  return { left, width, bottom: viewport.height - anchor.top + gap, maxHeight: above }
}


export interface AnchoredOptions extends PlaceOptions {
  /** Make the popover as wide as its anchor (the combobox list). */
  matchAnchor?: boolean
  /** Phones (760 px and below) let CSS draw a bottom sheet. Only for popovers with that CSS. Default false. */
  phoneSheet?: boolean
}

const NO_OPTIONS: AnchoredOptions = {}

// Writes the placement onto the popover.
export function positionPopover(popover: HTMLElement, anchor: HTMLElement, opts: AnchoredOptions = NO_OPTIONS): void {
  if (opts.phoneSheet === true && isPhoneLayout()) {
    popover.removeAttribute('style')
    return
  }
  const box = anchor.getBoundingClientRect()
  const size = { width: opts.matchAnchor ? box.width : popover.offsetWidth, height: popover.offsetHeight }
  const placed = placePopover(box, size, { width: window.innerWidth, height: window.innerHeight }, opts)
  popover.style.left = `${placed.left}px`
  popover.style.width = `${placed.width}px`
  popover.style.top = placed.top === undefined ? '' : `${placed.top}px`
  popover.style.bottom = placed.bottom === undefined ? '' : `${placed.bottom}px`
  popover.style.maxHeight = `${placed.maxHeight}px`
}

// Places the popover when it mounts and again on scroll and resize while open.
// Returns the ref to put on the popover element.
export function useAnchoredPopover<T extends HTMLElement>(anchor: RefObject<HTMLElement | null>, open: boolean, opts: AnchoredOptions = NO_OPTIONS) {
  const node = useRef<T | null>(null)
  const place = useCallback(() => {
    if (node.current && anchor.current) positionPopover(node.current, anchor.current, opts)
  }, [anchor, opts])

  useEffect(() => {
    if (!open) return
    window.addEventListener('scroll', place, true)
    window.addEventListener('resize', place)
    return () => {
      window.removeEventListener('scroll', place, true)
      window.removeEventListener('resize', place)
    }
  }, [open, place])

  return useCallback((element: T | null) => {
    node.current = element
    if (element) place()
  }, [place])
}
