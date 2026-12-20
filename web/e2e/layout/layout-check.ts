import type { Page } from '@playwright/test'

// Finds layout faults on the open page: text clipped or ellipsised, values that wrap, sibling boxes that overlap, and
// sideways scroll. Boxes are HTML only (chart marks and labels in SVG overlap on purpose). An element whose text is meant
// to truncate says so with data-ellipsis="ok"; a value that must stay on one line carries data-one-line.
export function layoutProblems(page: Page): Promise<string[]> {
  return page.evaluate(() => {
    const label = (element: Element) => {
      const classes = (element.getAttribute('class') ?? '').trim().split(/\s+/).slice(0, 2).join('.')
      const text = (element.textContent).trim().slice(0, 40)
      const tag = element.tagName.toLowerCase()
      const selector = classes === '' ? tag : `${tag}.${classes}`
      return `<${selector}> "${text}"`
    }
    const shown = (element: Element) => {
      const box = element.getBoundingClientRect()
      const style = getComputedStyle(element)
      return box.width > 1 && box.height > 1 && style.visibility !== 'hidden' && style.display !== 'none' && style.opacity !== '0' && !element.closest('[aria-hidden="true"]')
    }
    const hasOwnText = (element: Element) => Array.from(element.childNodes).some((node) => node.nodeType === Node.TEXT_NODE && (node.textContent ?? '').trim() !== '')

    function sidewaysScroll(): string[] {
      const root = document.documentElement
      return root.scrollWidth > root.clientWidth ? [`page scrolls sideways: scrollWidth ${String(root.scrollWidth)} > ${String(root.clientWidth)}`] : []
    }

    function clippedText(): string[] {
      return Array.from(document.body.querySelectorAll('*')).flatMap((element) => {
        if (!shown(element) || !hasOwnText(element) || element.clientWidth === 0 || element.getAttribute('data-ellipsis') === 'ok') return []
        const style = getComputedStyle(element)
        const scrolls = style.overflowX === 'auto' || style.overflowX === 'scroll'
        return element.scrollWidth > element.clientWidth + 1 && !scrolls ? [`text clipped in ${label(element)}: ${String(element.scrollWidth)} > ${String(element.clientWidth)}`] : []
      })
    }

    function wrappedValues(): string[] {
      return Array.from(document.querySelectorAll<HTMLElement>('[data-one-line]')).flatMap((element) => {
        if (!shown(element)) return []
        const size = parseFloat(getComputedStyle(element).fontSize)
        return element.getBoundingClientRect().height > size * 1.6 ? [`value wraps onto two lines in ${label(element)}`] : []
      })
    }

    function overlappingSiblings(): string[] {
      const found: string[] = []
      for (const parent of Array.from(document.body.querySelectorAll('*'))) {
        if (!shown(parent)) continue
        const boxes = Array.from(parent.children).filter((child): child is HTMLElement => child instanceof HTMLElement && shown(child) && !['absolute', 'fixed'].includes(getComputedStyle(child).position))
        for (const [i, first] of boxes.entries()) {
          for (const second of boxes.slice(i + 1)) {
            if (overlaps(first, second)) found.push(`siblings overlap: ${label(first)} and ${label(second)}`)
          }
        }
      }
      return found
    }

    function overlaps(first: HTMLElement, second: HTMLElement): boolean {
      const a = first.getBoundingClientRect()
      const b = second.getBoundingClientRect()
      return Math.min(a.right, b.right) - Math.max(a.left, b.left) > 1 && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 1
    }

    return [...sidewaysScroll(), ...clippedText(), ...wrappedValues(), ...overlappingSiblings()]
  })
}
