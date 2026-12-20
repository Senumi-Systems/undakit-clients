import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { Checkbox } from './checkbox'

describe('Checkbox', () => {
  it.each([
    { name: 'box is 18px with 4px corners', token: 'rounded-[4px]' },
    { name: 'unchecked box uses the control line and paper', token: 'border-ws-line-control' },
    { name: 'checked and indeterminate fill with the accent', token: 'peer-checked:bg-ws-accent' },
    { name: 'indeterminate fills with the accent too', token: 'peer-indeterminate:bg-ws-accent' },
    { name: 'default box is 18px', token: 'size-[18px]' },
    { name: 'unchecked border colour is the control line', token: 'border-ws-line-control' },
    { name: 'checked border is the accent', token: 'peer-checked:border-ws-accent' },
    { name: 'touch hit area is 44px on touch screens', token: 'touch:after:-inset-[13px]' },
    { name: 'keyboard focus draws the accent ring', token: 'peer-focus-visible:outline-ws-accent' },
  ])('$name', ({ token }) => {
    expect(renderToStaticMarkup(<Checkbox />)).toContain(token)
  })

  it('size="md" draws the 20px box and drops the 18px box', () => {
    const html = renderToStaticMarkup(<Checkbox size="md" />)
    expect(html).toContain('size-5')
    expect(html).not.toContain('size-[18px]')
  })

  it('renders a visually hidden native checkbox so Space and forms keep working', () => {
    const html = renderToStaticMarkup(<Checkbox aria-label="Select row" checked readOnly />)
    expect(html).toContain('type="checkbox"')
    expect(html).toContain('sr-only')
    expect(html).toContain('aria-label="Select row"')
    expect(html).toContain('checked=""')
  })

  it('draws the check mark when checked and the dash only when indeterminate', () => {
    const html = renderToStaticMarkup(<Checkbox checked readOnly />)
    expect(html).toContain('ws-tick-check]:block')
    expect(html).toContain('ws-tick-minus]:block')
  })

  it('the tick is a 12px svg with the design check path', () => {
    const html = renderToStaticMarkup(<Checkbox checked readOnly />)
    expect(html).toMatch(/<svg width="12" height="12"[^>]*class="ws-tick-check"/)
    expect(html).toContain('d="M4 10l4 4 8-8"')
  })
})

// Checkboxes come from the designed Checkbox (ui/checkbox.tsx). A raw
// type="checkbox" under src/components would show the browser's own box.
// Switch (role="switch") in ui/primitives.tsx is a toggle, not a checkbox, and is exempt.
describe('no native checkboxes', () => {
  const walk = (dir: string): string[] => readdirSync(dir).flatMap((name) => {
    const path = join(dir, name)
    return statSync(path).isDirectory() ? walk(path) : /\.tsx$/.test(name) && !/\.test\.tsx$/.test(name) ? [path] : []
  })

  it('has no raw type="checkbox" input under src/components', () => {
    const offenders = walk(__dirname.replace(/\/ui$/, ''))
      .filter((file) => !file.endsWith('/ui/checkbox.tsx') && !file.endsWith('/ui/switch.tsx'))
      .flatMap((file) => readFileSync(file, 'utf8').split('\n')
        .filter((line) => /type=["'{]\s*["']?checkbox/.test(line) && !line.includes('role="switch"'))
        .map((line) => `${file}: ${line.trim()}`))
    expect(offenders).toEqual([])
  })
})

describe('Checkbox label', () => {
  it('sets children after the box as the label, in text-sm', () => {
    const html = renderToStaticMarkup(<Checkbox checked readOnly>Import valid rows</Checkbox>)
    expect(html).toContain('<span class="min-w-0">Import valid rows</span>')
    expect(html).toContain('text-sm')
  })
})

// A switch is a role="switch" control in the library Switch (ui/switch.tsx) only.
describe('no raw switches', () => {
  it('has no role="switch" outside the library Switch', () => {
    const walk = (dir: string): string[] => readdirSync(dir).flatMap((name) => {
      const path = join(dir, name)
      return statSync(path).isDirectory() ? walk(path) : /\.tsx$/.test(name) && !/\.test\.tsx$/.test(name) ? [path] : []
    })
    const offenders = walk(join(__dirname, '..', '..'))
      .filter((file) => !file.endsWith('ui/switch.tsx'))
      .filter((file) => /role=["']switch["']/.test(readFileSync(file, 'utf8')))
    expect(offenders).toEqual([])
  })
})
