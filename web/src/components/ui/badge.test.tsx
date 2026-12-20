import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { Badge } from './badge'

const classOf = (html: string) => (html.match(/^<span class="([^"]*)"/)?.[1] ?? '').split(/\s+/)
const hasDot = (html: string) => html.includes('rounded-full bg-current')

describe('Badge tones', () => {
  it.each([
    { name: 'neutral', tone: 'neutral' as const, has: ['bg-ws-slate-tint', 'text-ws-slate'] },
    { name: 'info', tone: 'info' as const, has: ['bg-ws-info-tint', 'text-ws-info-ink'] },
    { name: 'success', tone: 'success' as const, has: ['bg-ws-success-tint', 'text-ws-success-ink'] },
    { name: 'warning', tone: 'warning' as const, has: ['bg-ws-amber-tint', 'text-ws-amber-ink'] },
    { name: 'danger', tone: 'danger' as const, has: ['bg-ws-red-tint', 'text-ws-red-ink'] },
  ])('$name tone uses its tint and ink', ({ tone, has }) => {
    const html = renderToStaticMarkup(<Badge tone={tone}>Paid</Badge>)
    const classes = classOf(html)
    for (const token of [...has, 'h-[22px]', 'rounded-full']) expect(classes).toContain(token)
    expect(hasDot(html)).toBe(true)
  })

  it.each([
    { name: 'outline is neutral, not amber', variant: 'outline' as const, has: ['text-ws-slate'], hasNot: ['text-ws-amber-ink', 'bg-ws-amber-tint'] },
    { name: 'default is neutral', variant: 'default' as const, has: ['text-ws-slate'], hasNot: ['text-ws-red-ink'] },
    { name: 'destructive is danger', variant: 'destructive' as const, has: ['text-ws-red-ink', 'bg-ws-red-tint'], hasNot: ['text-ws-slate'] },
  ])('$name', ({ variant, has, hasNot }) => {
    const classes = classOf(renderToStaticMarkup(<Badge variant={variant}>x</Badge>))
    for (const token of has) expect(classes).toContain(token)
    for (const token of hasNot) expect(classes).not.toContain(token)
  })

  it.each([
    { name: 'tone shows a dot', props: { tone: 'info' as const }, dot: true },
    { name: 'variant-only renders a plain label', props: { variant: 'secondary' as const }, dot: false },
    { name: 'dot can be turned off with a tone', props: { tone: 'success' as const, dot: false }, dot: false },
    { name: 'dot can be turned on without a tone', props: { variant: 'outline' as const, dot: true }, dot: true },
  ])('$name', ({ props, dot }) => {
    expect(hasDot(renderToStaticMarkup(<Badge {...props}>x</Badge>))).toBe(dot)
  })
})

describe('Badge is a label, not a control', () => {
  it.each([
    { name: 'status tone', props: { tone: 'warning' as const } },
    { name: 'legacy variant', props: { variant: 'destructive' as const } },
  ])('$name has no tab stop and no button role', ({ props }) => {
    const html = renderToStaticMarkup(<Badge {...props}>Overdue</Badge>)
    expect(html).not.toContain('tabindex')
    expect(html).not.toContain('role="button"')
    expect(html.startsWith('<span')).toBe(true)
  })
})
