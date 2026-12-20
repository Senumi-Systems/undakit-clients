import { fireEvent, screen } from '@testing-library/react'

// Opens a SelectField by its accessible name and picks one of its options from the drawn list.
// The list is portalled to the body, so options are looked up on the screen.
export function pickOption(name: string | RegExp, option: string | RegExp, root: HTMLElement = document.body): void {
  const box = Array.from(root.querySelectorAll<HTMLElement>('[role="combobox"]')).find((element) => matches(element, name))
  if (!box) throw new Error(`No select named ${String(name)}`)
  fireEvent.click(box)
  fireEvent.click(screen.getByRole('option', { name: option }))
}

function matches(element: HTMLElement, name: string | RegExp): boolean {
  const label = labelOf(element)
  return typeof name === 'string' ? label.trim() === name : name.test(label)
}

// The name a box is known by: its aria-label, else the text of the label that points at it.
function labelOf(element: HTMLElement): string {
  const own = element.getAttribute('aria-label')
  if (own !== null) return own
  const pointing = Array.from(document.querySelectorAll('label')).find((label) => label.htmlFor === element.id)
  return pointing?.textContent ?? ''
}
