import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { FirstRunChecklist, type FirstRunItem } from './FirstRunChecklist'

const items: FirstRunItem[] = [
  { id: 'a', title: 'Add first record', detail: 'Start with one entry', done: true },
  { id: 'b', title: 'Invite a teammate', detail: 'They sign in with their own account', done: false, onOpen: () => {}, openLabel: 'Invite' },
  { id: 'c', title: 'Make a test entry', detail: 'Then delete it, or keep it', done: false },
]

describe('FirstRunChecklist', () => {
  it.each([
    { name: 'counts done items in the progress label', contains: ['1 of 3'] },
    { name: 'exposes the progress bar with its numbers', contains: ['role="progressbar"', 'aria-valuenow="1"', 'aria-valuemax="3"'] },
    { name: 'opens a real screen from each open item that has one', contains: ['>Invite</button>'] },
    { name: 'renders no action for open items without a screen', absent: ['>Open</button>'] },
    { name: 'marks done items with a strike-through title', contains: ['line-through'] },
  ])('$name', ({ contains = [], absent = [] }) => {
    const html = renderToStaticMarkup(<FirstRunChecklist title="Set up" items={items} />)
    for (const text of contains) expect(html).toContain(text)
    for (const text of absent) expect(html).not.toContain(text)
  })

  it('disables the assistant offer and names the reason', () => {
    const html = renderToStaticMarkup(<FirstRunChecklist title="Set up" items={items} assistant={{ label: 'Set this up for me', disabledReason: 'Available once the assistant is connected.' }} />)
    expect(html).toContain('disabled=""')
    expect(html).toContain('Available once the assistant is connected.')
  })

  it('offers a hide action only when the owner can dismiss it', () => {
    expect(renderToStaticMarkup(<FirstRunChecklist title="Set up" items={items} onDismiss={() => {}} />)).toContain('Hide this checklist')
    expect(renderToStaticMarkup(<FirstRunChecklist title="Set up" items={items} />)).not.toContain('Hide this checklist')
  })
})
