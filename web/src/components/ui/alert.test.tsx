import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { Alert, type AlertTone } from './alert'

const toneTokens: Array<[AlertTone, string]> = [
  ['danger', 'bg-ws-red-wash'],
  ['warning', 'bg-ws-amber-tint'],
  ['info', 'bg-ws-info-tint'],
  ['success', 'bg-ws-success-tint'],
]

describe('Alert', () => {
  it.each(toneTokens)('%s tone uses its tint and ink', (tone, bg) => {
    const html = renderToStaticMarkup(<Alert tone={tone} summary="Install didn’t finish." />)
    expect(html).toContain(bg)
    expect(html).toContain('rounded-ws-card')
  })

  it.each([
    { name: 'new problem is an alert', existing: false, role: 'alert' },
    { name: 'existing state is a status', existing: true, role: 'status' },
  ])('$name', ({ existing, role }) => {
    expect(renderToStaticMarkup(<Alert summary="Offline." existing={existing} />)).toContain(`role="${role}"`)
  })

  it('shows the summary bold, the next step after it, and an action last', () => {
    const html = renderToStaticMarkup(<Alert summary="Install failed." next="Try again." action={<button type="button">Retry</button>} />)
    expect(html.indexOf('<strong')).toBeLessThan(html.indexOf('Try again.'))
    expect(html.indexOf('Try again.')).toBeLessThan(html.indexOf('Retry'))
  })

  it('hides its icon from assistive tech', () => {
    expect(renderToStaticMarkup(<Alert summary="x" />)).toContain('aria-hidden="true"')
  })
})
