// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { Accordion } from './accordion'

afterEach(cleanup)

function details(name: string): HTMLDetailsElement {
  const node = screen.getByText(name).closest('details')
  if (!node) throw new Error(`no details around ${name}`)
  return node
}

describe('Accordion', () => {
  it.each([
    { name: 'closed by default', props: {}, open: false },
    { name: 'open when it answers the main question', props: { defaultOpen: true }, open: true },
    { name: 'forced open while it holds an error', props: { hasError: true }, open: true },
  ])('renders $name', ({ props, open }) => {
    render(<Accordion summary="Help" {...props}><p>Body</p></Accordion>)
    expect(details('Help').open).toBe(open)
  })

  it('is a native details and summary, so Enter and Space toggle it in the browser', () => {
    render(<Accordion summary="Help"><p>Body</p></Accordion>)
    const summary = screen.getByText('Help').closest('summary')
    expect(summary).not.toBeNull()
    expect(details('Help').querySelector('summary')).toBe(summary)
  })

  it('tracks the user opening and closing it', () => {
    render(<Accordion summary="Help"><p>Body</p></Accordion>)
    const node = details('Help')
    node.open = true
    fireEvent(node, new Event('toggle'))
    expect(node.open).toBe(true)
    node.open = false
    fireEvent(node, new Event('toggle'))
    expect(node.open).toBe(false)
  })

  it('cannot be collapsed while it holds an error, and reopens its content', () => {
    render(<Accordion summary="Address" hasError><p>Street is required</p></Accordion>)
    const node = details('Address')
    node.open = false
    fireEvent(node, new Event('toggle'))
    expect(node.open).toBe(true)
    expect(node.dataset.error).toBe('true')
    expect(screen.getByText('Street is required')).toBeTruthy()
  })
})
