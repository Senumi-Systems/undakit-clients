import { readFileSync } from 'node:fs'
import { isValidElement, type ReactElement, type ReactNode } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { describe, expect, it, vi } from 'vitest'
import { RegisterLayoutView, TillHeader, type RegisterLayoutViewProps, type TillHeaderProps } from './RegisterLayout'

type ClickableProps = { onClick?: () => void; children?: ReactNode; 'aria-label'?: string; showOverlay?: boolean }

function findByLabel(node: ReactNode, label: RegExp): ReactElement<ClickableProps> | undefined {
  if (Array.isArray(node)) {
    for (const child of node) {
      const found = findByLabel(child, label)
      if (found) return found
    }
    return undefined
  }
  if (!isValidElement<ClickableProps>(node)) return undefined
  if (label.test(node.props['aria-label'] || '')) return node
  return findByLabel(node.props.children, label)
}

function props(overrides: Partial<RegisterLayoutViewProps> = {}): RegisterLayoutViewProps {
  return {
    main: <div data-testid="catalogue">Catalogue</div>,
    side: <div data-testid="lines">Lines</div>,
    count: 3,
    totalLabel: 'KES 450.00',
    sheetOpen: false,
    onSheetOpenChange: vi.fn(),
    onCharge: vi.fn(),
    ...overrides,
  }
}

function findAllByLabel(node: ReactNode, label: RegExp, found: Array<ReactElement<ClickableProps>> = []): Array<ReactElement<ClickableProps>> {
  if (Array.isArray(node)) {
    node.forEach((child) => findAllByLabel(child, label, found))
  } else if (isValidElement<ClickableProps>(node)) {
    if (label.test(node.props['aria-label'] || '')) found.push(node)
    findAllByLabel(node.props.children, label, found)
  }
  return found
}


describe('RegisterLayoutView', () => {
  it('places main left and a fixed-width side region with an always-visible total bar on tablets', () => {
    const markup = renderToStaticMarkup(<RegisterLayoutView {...props()} />)

    expect(markup).toContain('@min-[861px]/app:grid-cols-[minmax(0,1fr)_400px]')
    expect(markup.indexOf('Catalogue')).toBeLessThan(markup.indexOf('Lines'))
    expect(markup).toMatch(/data-register-region="side"[^>]*class="[^"]*hidden[^"]*@min-\[861px\]\/app:flex/)
    expect(markup).toMatch(/data-register-footer[^>]*>.*KES 450\.00.*Take payment/)
  })

  it('switches by the app container width, never the viewport or touch', () => {
    const markup = renderToStaticMarkup(<RegisterLayoutView {...props({ status: <span>Counter 1</span>, hints: <kbd>↵</kbd> })} />)

    // Viewport breakpoints would ignore the root zoom of a phone in "Desktop site" mode.
    expect(markup).not.toMatch(/\bmd:/)
    // The counter line and key hints show whenever the app is wider than 760 px, tablets included.
    expect(markup).toMatch(/class="[^"]*@min-\[761px\]\/app:flex[^"]*" data-register-region="status"/)
    expect(markup).not.toMatch(/class="[^"]*(phone|touch):[^"]*" data-register-region="status"/)
    expect(markup).toMatch(/class="[^"]*@min-\[761px\]\/app:inline-flex[^"]*"[^>]*>.*↵/)
  })

  it('shows count, total and Review in a phone sale bar that opens the sale as a sheet', () => {
    const onSheetOpenChange = vi.fn()
    const view = RegisterLayoutView(props({ onSheetOpenChange }))
    const markup = renderToStaticMarkup(view)

    expect(markup).toMatch(/data-register-bar[^>]*class="[^"]*@min-\[861px\]\/app:hidden/)
    expect(markup).toMatch(/data-register-bar.*3 items.*KES 450\.00.*Review ›/)
    findByLabel(view, /^Review sale: 3 items/)?.props.onClick?.()
    expect(onSheetOpenChange).toHaveBeenCalledWith(true)
  })

  it.each([
    [1, '1 item'],
    [6, '6 items'],
  ])('lays the phone sale bar out as three parts with no separator for %i items', (count, label) => {
    const markup = renderToStaticMarkup(<RegisterLayoutView {...props({ count, totalLabel: 'KES 1,620' })} />)
    const bar = markup.slice(markup.indexOf('data-register-bar'), markup.indexOf('</button>', markup.indexOf('data-register-bar')))
    const parts = [...bar.matchAll(/<span[^>]*>([^<]*)<\/span>/g)].map((match) => match[1])

    expect(parts).toEqual([label, 'KES 1,620', 'Review ›'])
    expect(bar).not.toContain('·')
  })

  it('opens the sale as a bottom sheet on phones, with no scrim over the till header', () => {
    const view = RegisterLayoutView(props({ sheetOpen: true }))
    const markup = renderToStaticMarkup(view)

    expect(markup).not.toContain('data-register-bar')
    // The sheet's close is the chevron in the sale header (CartPanel), so the sheet itself shows no overlay.
    const sheet = findAllByLabel(view, /^Current sale$/).find((node) => 'showOverlay' in node.props)
    expect(sheet?.props.showOverlay).toBe(false)
  })

  it('draws the till header: Back, Till, the counter line, the keyboard hints and the connection pill', () => {
    const markup = renderToStaticMarkup(<RegisterLayoutView {...props({ status: <span>Counter 1</span>, hints: <kbd>↵</kbd>, online: false })} />)

    expect(markup).toContain('data-till-header')
    expect(markup).toMatch(/data-till-header[^>]*>.*aria-label="Back".*<strong[^>]*>Till<\/strong>/)
    expect(markup).toMatch(/data-register-region="status"[^>]*>.*Counter 1/)
    expect(markup).toMatch(/<kbd>↵<\/kbd>/)
    expect(markup).toMatch(/Offline/)
  })

  it('shows Online by default and Back calls the handler', () => {
    const onBack = vi.fn()
    const view = RegisterLayoutView(props({ onBack }))
    expect(renderToStaticMarkup(view)).toContain('Online')
    const header = (view.props.children as ReactNode[]).find((child): child is ReactElement<TillHeaderProps> => isValidElement(child) && child.type === TillHeader)
    header?.props.onBack()
    expect(onBack).toHaveBeenCalledTimes(1)
  })

  it('fills the status and header-action slots with the till header at 52px and no forced control height', () => {
    const markup = renderToStaticMarkup(<RegisterLayoutView {...props({ status: <span>Open</span>, actions: <button type="button">Hold</button> })} />)

    expect(markup).toMatch(/data-register-region="status"[^>]*>.*Open/)
    expect(markup).toMatch(/data-register-region="actions"[^>]*>.*Hold/)
    expect(markup).toContain('h-[52px]')
    expect(markup).not.toContain('[&amp;_button]:min-h-12')
  })

  it('draws Take payment as the primary action with its F4 key', () => {
    const markup = renderToStaticMarkup(<RegisterLayoutView {...props()} />)
    expect(markup).toMatch(/<button[^>]*data-shortcut-key="F4"[^>]*>Take payment/)
  })

  it('shows the F4 key once on Take payment: one Kbd cap, and the CSS hint steps aside for it', () => {
    const markup = renderToStaticMarkup(<RegisterLayoutView {...props()} />)
    const button = markup.match(/<button[^>]*data-shortcut-key="F4"[^>]*>.*?<\/button>/)?.[0] ?? ''

    expect(button.match(/<kbd/g)).toHaveLength(1)
    expect(button.match(/>F4</g)).toHaveLength(1)
    // The stylesheet adds its own key cap from data-shortcut-key; it must not draw a second one beside Kbd.
    const css = readFileSync(new URL('../../styles/index.css', import.meta.url), 'utf8')
    expect(css).toContain('[data-shortcut-key]:not(:has(kbd))::after')
    expect(css).not.toMatch(/\[data-register-layout\] \[data-shortcut-key\]::after/)
  })

  it('fills Take payment with the library primary action, not the old brand class', () => {
    const markup = renderToStaticMarkup(<RegisterLayoutView {...props()} />)
    const tag = markup.match(/<button[^>]*data-shortcut-key="F4"[^>]*>/)?.[0] ?? ''

    expect(tag).toContain('bg-ws-action')
    expect(tag).toContain('h-[52px]')
    expect(tag).not.toContain('bg-primary')
    expect(markup).toContain('>F4<')
  })

  it('takes the side column for payment when wide, with an Items link back to the sale', () => {
    // The payment step shows the sale header, which reads the till's queries.
    const markup = renderToStaticMarkup(<QueryClientProvider client={new QueryClient()}><RegisterLayoutView {...props({ paymentOpen: true, payment: <span>Pay here</span>, wide: true })} /></QueryClientProvider>)

    expect(markup).toMatch(/<aside[^>]*>.*data-register-payment.*Pay here/)
    expect(markup).toMatch(/data-register-payment.*Items/)
    expect(markup).not.toContain('data-testid="lines"')
  })

  it('keeps payment out of the side column on phones: it takes the sale sheet instead', () => {
    const markup = renderToStaticMarkup(<QueryClientProvider client={new QueryClient()}><RegisterLayoutView {...props({ paymentOpen: true, payment: <span>Pay here</span>, wide: false })} /></QueryClientProvider>)

    expect(markup).not.toContain('Pay here')
    expect(markup).toContain('data-testid="lines"')
  })

  it('keeps the sale in the side column while payment is closed', () => {
    const markup = renderToStaticMarkup(<RegisterLayoutView {...props({ paymentOpen: false, payment: <span>Pay here</span>, wide: true })} />)

    expect(markup).toContain('data-testid="lines"')
    expect(markup).not.toContain('Pay here')
  })

  it('replaces the register body with the held list while it is open, and hides the sale bar', () => {
    const markup = renderToStaticMarkup(<RegisterLayoutView {...props({ held: <div>Held list here</div>, heldOpen: true })} />)

    expect(markup).toContain('Held list here')
    expect(markup).toMatch(/class="[^"]*\bhidden\b[^"]*"[^>]*>(<div[^>]*>)?<div data-testid="catalogue"/)
    expect(markup).not.toContain('data-register-bar')
  })

  it('shows the register body and sale bar when the held list is closed', () => {
    const markup = renderToStaticMarkup(<RegisterLayoutView {...props({ held: <div>Held list here</div>, heldOpen: false })} />)

    expect(markup).not.toContain('Held list here')
    expect(markup).toContain('data-register-bar')
  })

  it('disables Charge on an empty cart', () => {
    const markup = renderToStaticMarkup(<RegisterLayoutView {...props({ count: 0 })} />)

    expect(markup).toMatch(/<button[^>]*disabled=""[^>]*>Take payment/)
  })
})

describe('till header phases (WS-Till header, owner ruling 2026-11-18)', () => {
  it.each([
    ['sale', {}, true],
    ['held list', { heldOpen: true, held: <div>Held list here</div> }, false],
    ['cash in or out', { shift: <div>Cash step</div> }, false],
  ])('shows the ⋯ menu and key hints in the %s phase: %s', (_phase, extra, shown) => {
    const markup = renderToStaticMarkup(<RegisterLayoutView {...props({ actions: <button type="button">Till menu</button>, hints: <kbd>↵</kbd>, ...extra })} />)

    expect(markup.includes('Till menu')).toBe(shown)
    expect(markup.includes('<kbd>↵</kbd>')).toBe(shown)
  })

  it('draws no Shortcuts button in the header; the help sheet mounts beside the layout', () => {
    const markup = renderToStaticMarkup(<RegisterLayoutView {...props({ shortcutHelp: <div>Help sheet</div> })} />)

    expect(markup).not.toContain('Shortcuts')
    expect(markup).toContain('Help sheet')
  })

  it('draws Back as a 44 px chevron-left, full-bleed with no page inset', () => {
    const markup = renderToStaticMarkup(<RegisterLayoutView {...props()} />)

    expect(markup).toMatch(/aria-label="Back"[^>]*class="[^"]*size-11/)
    expect(markup).toMatch(/data-till-header[^>]*class="[^"]*\bpx-4\b/)
    expect(markup).not.toContain('-mx-1')
  })
})
