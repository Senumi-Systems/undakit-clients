import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

// The stylesheet source, read as plain text (vitest does not process CSS).
const css = readFileSync(new URL('./index.css', import.meta.url), 'utf8')

// The declarations of the first rule whose selector list contains `selector` exactly.
function rule(selector: string): string {
  const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  const match = new RegExp(`(^|\\n)${escaped}(,[^{]*)?\\s*\\{([^}]*)\\}`).exec(css)
  if (!match) throw new Error(`missing rule for ${selector}`)
  return match[3]
}

describe('card text', () => {
  it('sets card titles to 15 px semibold ink', () => {
    const body = rule('.uk-card-title')
    expect(body).toContain('font-size: 15px')
    expect(body).toContain('font-weight: 600')
    expect(body).toContain('var(--ws-ink)')
  })

  it('sets card descriptions to 13 px ink-3', () => {
    const body = rule('.uk-text-meta')
    expect(body).toContain('font-size: 13px')
    expect(body).toContain('var(--ws-ink-3)')
  })
})

describe('cards inside the settings panel', () => {
  it('draw a hairline ws-line border, 12 px radius, no shadow, paper fill', () => {
    const body = rule('.undakit-settings-tab-panel .uk-card')
    expect(body).toContain('1px solid var(--ws-line)')
    expect(body).toContain('border-radius: 12px')
    expect(body).toContain('box-shadow: none')
    expect(body).toContain('var(--ws-paper)')
  })

  it('pad header, body and footer 16 px by 20 px', () => {
    const body = rule('.undakit-settings-tab-panel .uk-card-header')
    expect(body).toContain('padding: 16px 20px')
  })
})

describe('content inset', () => {
  it('removes the page frame side padding inside the settings panel', () => {
    expect(rule('.undakit-settings-tab-panel > .undakit-page-frame')).toContain('padding-inline: 0')
  })
})
