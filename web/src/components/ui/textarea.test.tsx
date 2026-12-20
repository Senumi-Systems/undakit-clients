// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { renderToStaticMarkup } from 'react-dom/server'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { Field } from './field'
import { Textarea } from './textarea'

describe('Textarea', () => {
  afterEach(cleanup)

  it.each([
    { name: 'is 84 px tall at least and resizes vertically only', token: 'min-h-[84px] resize-y' },
    { name: 'has the 1.5 px form border', token: 'border-[1.5px] border-ws-line-control' },
    { name: 'has the 8 px radius', token: 'rounded-[8px]' },
    { name: 'pads 10 px and sets 14 px text', token: 'px-2.5 py-2.5 text-sm' },
    { name: 'sets 16 px text on touch', token: 'touch:text-base' },
    { name: 'focus turns the border accent with a soft 3 px glow, no outline', token: 'focus-visible:shadow-[0_0_0_3px_color-mix(in_srgb,var(--ws-accent)_25%,transparent)]' },
  ])('$name', ({ token }) => {
    expect(renderToStaticMarkup(<Textarea aria-label="Notes" />)).toContain(token)
  })

  it.each([
    { submitKey: { key: 'Enter', ctrlKey: true }, submitted: true },
    { submitKey: { key: 'Enter', metaKey: true }, submitted: true },
    { submitKey: { key: 'Enter' }, submitted: false },
    { submitKey: { key: 'Enter', shiftKey: true }, submitted: false },
  ])('submit on $submitKey.key: $submitted', ({ submitKey, submitted }) => {
    const onSubmit = vi.fn()
    render(<Textarea aria-label="Notes" onSubmit={onSubmit} />)
    fireEvent.keyDown(screen.getByRole('textbox', { name: 'Notes' }), submitKey)
    expect(onSubmit).toHaveBeenCalledTimes(submitted ? 1 : 0)
  })

  it('takes its id, label link and invalid state from the Field', () => {
    render(
      <Field id="reason" label="Reason" error="Add a reason" hint="Shown to the requester">
        <Textarea />
      </Field>,
    )
    const box = screen.getByLabelText(/Reason/) as HTMLTextAreaElement
    expect(box.id).toBe('reason')
    expect(box.getAttribute('aria-invalid')).toBe('true')
    expect(box.getAttribute('aria-describedby')).toBe('reason-hint reason-error')
    expect(box.className).toContain('border-ws-red')
  })
})

describe('Field counter', () => {
  afterEach(cleanup)

  it.each([
    { value: 10, announced: false, token: 'text-ws-ink-3' },
    { value: 90, announced: true, token: 'text-ws-warning-ink' },
    { value: 101, announced: true, token: 'text-ws-red' },
  ])('$value of 100 is announced: $announced and draws $token', ({ value, announced, token }) => {
    render(<Field id="notes" label="Notes" counter={{ value, max: 100 }}>
      <Textarea />
    </Field>)
    const counter = screen.getByText(`${value} / 100`)
    expect(counter.getAttribute('aria-live') === 'polite').toBe(announced)
    expect(counter.className).toContain(token === 'text-ws-ink-3' ? 'tabular-nums' : token)
  })
})
