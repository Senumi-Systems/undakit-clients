/**
 * Height in px of the rendered receipt inside a same-origin preview frame, or null when it cannot be measured
 * (cross-origin frame, or nothing rendered yet). The frame is collapsed to 0 px first so its viewport does not
 * set a floor on scrollHeight, then restored before the browser paints.
 */
export function measureFrame(frame: Pick<HTMLIFrameElement, 'contentDocument' | 'style'> | null): number | null {
  if (!frame) return null
  let doc: Document | null
  try {
    doc = frame.contentDocument
  } catch {
    return null
  }
  if (!doc?.documentElement) return null
  const previous = frame.style.height
  frame.style.height = '0px'
  const height = doc.documentElement.scrollHeight
  frame.style.height = previous
  return height > 0 ? height : null
}
