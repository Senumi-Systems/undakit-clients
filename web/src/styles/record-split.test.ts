/// <reference types="node" />
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { RECORD_PANEL_WIDTH } from '@/components/views/record-panel-route'

// The stylesheet source, read as plain text (vitest does not process CSS).
const css = readFileSync(new URL('./index.css', import.meta.url), 'utf8')

describe('record split gutter', () => {
  it('reserves the panel width plus a 20px gutter on the list page', () => {
    const rule = css.match(/\.undakit-page-frame\.undakit-page-frame--record-split\s*\{([^}]*)\}/)?.[1] ?? ''
    expect(rule).toContain(`padding-right: calc(${RECORD_PANEL_WIDTH}px + 20px)`)
  })
})
