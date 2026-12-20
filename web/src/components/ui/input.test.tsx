import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { Field } from './field'
import { Input } from './input'

describe('Input', () => {
  it.each([
    { name: 'is 36px with 8px corners and the control line border', props: {}, token: 'h-9' },
    { name: 'size sm is 32px', props: { size: 'sm' as const }, token: 'h-8' },
    { name: 'phone width is 44px with 16px text', props: {}, token: 'touch:min-h-11' },
    { name: 'focus turns the border accent with a soft 3 px glow, no outline', props: {}, token: 'focus-visible:shadow-[0_0_0_3px_color-mix(in_srgb,var(--ws-accent)_25%,transparent)]' },
    { name: 'disabled uses the surface-2 box', props: { disabled: true }, token: 'disabled:bg-ws-surface-2' },
    { name: 'inline cell uses the row height and accent border', props: { inline: true }, token: 'border-ws-accent' },
  ])('$name', ({ props, token }) => {
    expect(renderToStaticMarkup(<Input {...props} />)).toContain(token)
  })

  it.each([
    { name: 'number gets the decimal keypad', props: { type: 'number' }, attr: 'inputMode="decimal"' },
    { name: 'text keeps no input mode', props: {}, attr: 'type="text"' },
    { name: 'search adds the leading magnifier padding', props: { search: true }, attr: 'pl-[34px]' },
  ])('$name', ({ props, attr }) => {
    expect(renderToStaticMarkup(<Input {...props} />)).toContain(attr)
  })

  it('shows the clear button only for a search field with a value', () => {
    const empty = renderToStaticMarkup(<Input search value="" onChange={() => {}} onClear={() => {}} />)
    const filled = renderToStaticMarkup(<Input search value="Wanjiru" onChange={() => {}} onClear={() => {}} />)
    expect(empty).not.toContain('aria-label="Clear"')
    expect(filled).toContain('aria-label="Clear"')
  })

  it.each([
    { name: 'error sets aria-invalid and the red border', props: { 'aria-invalid': true }, attrs: ['aria-invalid="true"', 'border-ws-red'] },
    { name: 'no error leaves aria-invalid off', props: {}, attrs: [] as string[] },
  ])('$name', ({ props, attrs }) => {
    const html = renderToStaticMarkup(<Input {...props} />)
    for (const attr of attrs) expect(html).toContain(attr)
    if (attrs.length === 0) expect(html).not.toContain('aria-invalid')
  })

  it('takes its id and aria-describedby from the Field it sits in', () => {
    const html = renderToStaticMarkup(
      <Field id="phone" label="Phone" hint="Digits only" error="Enter a phone number, like 0712 345 678.">
        <Input />
      </Field>,
    )
    expect(html).toContain('for="phone"')
    expect(html).toContain('id="phone"')
    expect(html).toContain('aria-describedby="phone-hint phone-error"')
    expect(html).toContain('aria-invalid="true"')
  })
})

describe('border widths', () => {
  const tokens = (html: string) => (html.match(/<input[^>]*class="([^"]*)"/)?.[1] ?? '').split(' ')
  it.each([
    { name: 'form fields keep the 1.5 px control border', props: {}, width: 'border-[1.5px]' },
    { name: 'error keeps the 1.5 px border and turns red', props: { 'aria-invalid': true }, width: 'border-[1.5px]', extra: 'border-ws-red' },
    { name: 'toolbar input uses the 1 px border', props: { variant: 'toolbar' as const }, width: 'border' },
    { name: 'search input uses the 1 px border', props: { search: true }, width: 'border' },
    { name: 'inline cell keeps its 2 px accent border', props: { inline: true }, width: 'border-2' },
  ])('$name', ({ props, width, extra }) => {
    const classes = tokens(renderToStaticMarkup(<Input {...props} />))
    expect(classes).toContain(width)
    if (extra) expect(classes).toContain(extra)
    if (width === 'border') expect(classes).not.toContain('border-[1.5px]')
    if (width === 'border-[1.5px]') expect(classes).not.toContain('border')
  })
})

describe('Field', () => {
  it.each([
    { name: 'required fields say so in words', mark: 'required' as const, text: ' (required)' },
    { name: 'optional fields say so in words', mark: 'optional' as const, text: ' (optional)' },
    { name: 'unmarked fields add nothing', mark: 'none' as const, text: '' },
  ])('$name', ({ mark, text }) => {
    const html = renderToStaticMarkup(<Field id="name" label="Name" mark={mark}><Input /></Field>)
    expect(html.includes(' (required)')).toBe(text === ' (required)')
    expect(html.includes(' (optional)')).toBe(text === ' (optional)')
    expect(html).not.toContain('*')
  })

  it('styles the label at 13 px ink-2 with the mark in ink-3 after it', () => {
    const html = renderToStaticMarkup(<Field id="name" label="Name" mark="required"><Input /></Field>)
    expect(html).toContain('<label id="name-label" for="name" class="flex items-center gap-1.5 text-[13px] font-semibold text-ws-ink-2">')
    expect(html).toContain('<span class="font-normal text-ws-ink-3"> (required)</span>')
  })

  it('shows the error as an alert before the hint and links it to the control', () => {
    const html = renderToStaticMarkup(<Field id="name" label="Name" hint="Use your full name." error="Enter a name."><Input /></Field>)
    expect(html).toContain('<p id="name-error" role="alert" class="text-xs font-semibold text-ws-red">Enter a name.</p>')
    expect(html.indexOf('Enter a name.')).toBeLessThan(html.indexOf('Use your full name.'))
    expect(html).toContain('aria-describedby="name-hint name-error"')
  })

  it('shows the counter as value / max and turns red over the limit', () => {
    const under = renderToStaticMarkup(<Field id="note" label="Note" counter={{ value: 12, max: 70 }}><Input /></Field>)
    const over = renderToStaticMarkup(<Field id="note" label="Note" counter={{ value: 71, max: 70 }}><Input /></Field>)
    expect(under).toContain('12 / 70')
    expect(under).not.toContain('text-ws-red')
    expect(over).toContain('71 / 70')
    expect(over).toContain('text-ws-red')
  })
})
