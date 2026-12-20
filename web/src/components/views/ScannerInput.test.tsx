// @vitest-environment jsdom
import { useState } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { lineId, resetCartMemory, useCartStore, type CartItem } from '@/lib/cart-store'
import ScannerInput from './ScannerInput'
import type { RegisteredComponentConfig } from './registry'

const SCOPE = 'scan-test'
const rows = {
  coffee: { name: 'ITEM-1', item_name: 'Coffee', barcode: '6001', price: 3 },
  mocha: { name: 'ITEM-2', item_name: 'Mocha coffee', barcode: '6002', price: 4 },
  tea: { name: 'ITEM-3', item_name: 'Tea', barcode: '7001', price: 2 },
}
const config: RegisteredComponentConfig = {
  id: 'scan', type: 'scanner_input', region: 'main', position: 0, label: 'Scan or search',
  bindings: { term_input: 'term', title: 'item_name', price: 'price', sku: 'barcode' },
}

function Harness({ lookup, onSearch = vi.fn(), bound = true, bindings }: {
  lookup?: (input: Record<string, unknown>) => Promise<Record<string, unknown>[]>
  onSearch?: (value: string) => void
  bound?: boolean
  bindings?: Record<string, string>
}) {
  const [lines, setLines] = useState<CartItem[]>([])
  const refresh = () => setLines(useCartStore.getState().readCart(SCOPE))
  return (
    <>
      <ScannerInput
        config={{ ...config, bindings: bindings ?? config.bindings }}
        lookup={bound ? lookup : undefined}
        onAction={(id, context) => {
          if (id === 'tap') { useCartStore.getState().addItem(SCOPE, context as Partial<CartItem>); refresh() }
          if (id === 'search') onSearch(String(context.value))
        }}
      />
      {lines.map((line) => (
        <button key={lineId(line)} type="button" onClick={() => { useCartStore.getState().increment(SCOPE, lineId(line)); refresh() }}>
          {`Increase ${line.product_name}`}
        </button>
      ))}
      <output data-testid="cart">{lines.map((line) => `${line.product_name}x${line.quantity}`).join(',')}</output>
    </>
  )
}

const field = () => screen.getByRole('textbox', { name: 'Scan or search' }) as HTMLInputElement
const cart = () => screen.getByTestId('cart').textContent
const catalogue = (input: Record<string, unknown>) => Promise.resolve(Object.values(rows).filter((row) => (
  row.item_name.toLowerCase().includes(String(input.term).toLowerCase()) || row.barcode === input.term
)))

beforeEach(() => { localStorage.clear(); resetCartMemory() })
afterEach(cleanup)

describe('scan or search field', () => {
  it('is focused on mount and at least 48px tall', () => {
    render(<Harness lookup={catalogue} />)
    expect(document.activeElement).toBe(field())
    expect(field().className).toContain('h-12')
  })

  it('adds the exact barcode match on Enter, even when the name search also returns other rows', async () => {
    const lookup = vi.fn(catalogue)
    render(<Harness lookup={lookup} />)
    const user = userEvent.setup()
    await user.type(field(), '6001{Enter}')
    await waitFor(() => expect(cart()).toBe('Coffeex1'))
    expect(lookup).toHaveBeenCalledWith({ term: '6001' })
    expect((field() as HTMLInputElement).value).toBe('')
    expect(document.activeElement).toBe(field())
  })

  it('increments on a repeat scan', async () => {
    render(<Harness lookup={catalogue} />)
    const user = userEvent.setup()
    await user.type(field(), '6001{Enter}')
    await waitFor(() => expect(cart()).toBe('Coffeex1'))
    await user.type(field(), '6001{Enter}')
    await waitFor(() => expect(cart()).toBe('Coffeex2'))
  })

  it('adds the only row returned for a name', async () => {
    render(<Harness lookup={catalogue} />)
    await userEvent.setup().type(field(), 'tea{Enter}')
    await waitFor(() => expect(cart()).toBe('Teax1'))
  })

  it('leaves several name matches to the tile grid instead of guessing', async () => {
    const onSearch = vi.fn()
    render(<Harness lookup={catalogue} onSearch={onSearch} />)
    await userEvent.setup().type(field(), 'coffee{Enter}')
    expect(await screen.findByText('2 matches. Pick one below.')).toBeTruthy()
    expect(cart()).toBe('')
    expect((field() as HTMLInputElement).value).toBe('coffee')
    expect(onSearch).toHaveBeenLastCalledWith('coffee')
  })

  it('says when nothing matches, keeps the text selected and the field focused', async () => {
    render(<Harness lookup={catalogue} />)
    await userEvent.setup().type(field(), '999999{Enter}')
    expect((await screen.findByRole('alert')).textContent).toBe('No item for 999999')
    expect(cart()).toBe('')
    expect((field() as HTMLInputElement).value).toBe('999999')
    expect(document.activeElement).toBe(field())
    expect(field().selectionStart).toBe(0)
    expect(field().selectionEnd).toBe(6)
  })

  it('shows lookup failures without losing the code', async () => {
    render(<Harness lookup={() => Promise.reject(new Error('Query unavailable'))} />)
    await userEvent.setup().type(field(), '6001{Enter}')
    expect((await screen.findByRole('alert')).textContent).toBe('Query unavailable')
    expect((field() as HTMLInputElement).value).toBe('6001')
  })

  it('reports every keystroke as a search and never reformats what was typed', async () => {
    const onSearch = vi.fn()
    render(<Harness lookup={catalogue} onSearch={onSearch} />)
    await userEvent.setup().type(field(), 'Ab-0 1')
    expect((field() as HTMLInputElement).value).toBe('Ab-0 1')
    expect(onSearch.mock.calls.map(([value]) => value)).toEqual(['A', 'Ab', 'Ab-', 'Ab-0', 'Ab-0 ', 'Ab-0 1'])
  })

  it('does nothing on Enter with an empty field', async () => {
    const lookup = vi.fn(catalogue)
    render(<Harness lookup={lookup} />)
    await userEvent.setup().type(field(), '   {Enter}')
    expect(lookup).not.toHaveBeenCalled()
  })

  it('asks for configuration instead of guessing field names', () => {
    render(<Harness lookup={catalogue} bindings={{}} />)
    expect(screen.getByRole('alert').textContent).toContain('term_input')
    expect(field().disabled).toBe(true)
  })

  it('keeps the legacy on_scan action when no lookup query is bound', async () => {
    const onAction = vi.fn()
    render(<ScannerInput config={{ ...config, bindings: undefined, label: 'Scan or search' }} onAction={onAction} />)
    await userEvent.setup().type(field(), '6001{Enter}')
    expect(onAction).toHaveBeenCalledWith('on_scan', { barcode: '6001', raw: '6001' })
  })
})

describe('focus', () => {
  it('returns to the field after a + click', async () => {
    render(<Harness lookup={catalogue} />)
    const user = userEvent.setup()
    await user.type(field(), '6001{Enter}')
    await user.click(await screen.findByRole('button', { name: 'Increase Coffee' }))
    expect(cart()).toBe('Coffeex2')
    await waitFor(() => expect(document.activeElement).toBe(field()))
  })

  it('does not take focus from an open dialog and returns when it closes', async () => {
    function WithDialog() {
      const [open, setOpen] = useState(false)
      return (
        <>
          <Harness lookup={catalogue} />
          <button type="button" onClick={() => setOpen(true)}>Open keypad</button>
          {open && (
            <div role="dialog" aria-modal="true">
              <input aria-label="Quantity" />
              <button type="button" onClick={() => setOpen(false)}>Done</button>
            </div>
          )}
        </>
      )
    }
    render(<WithDialog />)
    const user = userEvent.setup()
    await user.click(screen.getByRole('button', { name: 'Open keypad' }))
    screen.getByLabelText('Quantity').focus()
    await user.click(screen.getByRole('button', { name: 'Done' }))
    await waitFor(() => expect(document.activeElement).toBe(field()))
    await user.click(screen.getByRole('button', { name: 'Open keypad' }))
    await user.type(screen.getByLabelText('Quantity'), '12')
    expect((screen.getByLabelText('Quantity') as HTMLInputElement).value).toBe('12')
    expect(document.activeElement).toBe(screen.getByLabelText('Quantity'))
  })

  it('recovers focus when the focused control disappears, as after a completed payment', async () => {
    function Disappearing() {
      const [shown, setShown] = useState(true)
      return (
        <>
          <Harness lookup={catalogue} />
          {shown && <button type="button" onClick={() => setShown(false)}>Complete</button>}
        </>
      )
    }
    render(<Disappearing />)
    const user = userEvent.setup()
    await user.tab()
    screen.getByRole('button', { name: 'Complete' }).focus()
    await user.keyboard('{Enter}')
    await waitFor(() => expect(document.activeElement).toBe(field()))
  })

  it('leaves keyboard tabbing alone, even while the cart changes', async () => {
    render(<Harness lookup={catalogue} />)
    const user = userEvent.setup()
    await user.type(field(), '6001{Enter}')
    const increase = await screen.findByRole('button', { name: 'Increase Coffee' })
    await user.tab()
    await user.keyboard('{Enter}')
    await waitFor(() => expect(cart()).toBe('Coffeex2'))
    await new Promise((resolve) => setTimeout(resolve, 50))
    expect(document.activeElement).toBe(increase)
  })
})

function setPointer(kind: 'coarse' | 'fine') {
  const listeners = new Set<() => void>()
  vi.stubGlobal('matchMedia', (query: string) => ({
    matches: query === `(pointer: ${kind})`,
    media: query,
    addEventListener: (_: string, listener: () => void) => listeners.add(listener),
    removeEventListener: (_: string, listener: () => void) => listeners.delete(listener),
  }))
}

describe('on-screen keyboard', () => {
  afterEach(() => { vi.unstubAllGlobals() })

  it('stays out of the way on a touch device: focused, but inputmode none', () => {
    setPointer('coarse')
    render(<Harness lookup={catalogue} />)
    expect(document.activeElement).toBe(field())
    expect(field().getAttribute('inputmode')).toBe('none')
  })

  it('keeps the field focused after a tap elsewhere without asking for the keyboard', async () => {
    setPointer('coarse')
    render(<Harness lookup={catalogue} />)
    const user = userEvent.setup()
    await user.type(field(), '6001{Enter}')
    await user.click(await screen.findByRole('button', { name: 'Increase Coffee' }))
    await waitFor(() => expect(document.activeElement).toBe(field()))
    expect(field().getAttribute('inputmode')).toBe('none')
    expect(cart()).toBe('Coffeex2')
  })

  it('takes wedge-style key bursts while the keyboard is suppressed', async () => {
    setPointer('coarse')
    render(<Harness lookup={catalogue} />)
    await userEvent.setup().keyboard('6002{Enter}')
    await waitFor(() => expect(cart()).toBe('Mocha coffeex1'))
    expect(field().getAttribute('inputmode')).toBe('none')
  })

  it('opts in to typing when the field itself is tapped, and goes quiet again once it loses focus', async () => {
    setPointer('coarse')
    render(<Harness lookup={catalogue} />)
    const user = userEvent.setup()
    await user.click(field())
    expect(field().getAttribute('inputmode')).toBe('search')
    expect(document.activeElement).toBe(field())
    await user.type(field(), 'tea{Enter}')
    await waitFor(() => expect(cart()).toBe('Teax1'))
    await user.click(await screen.findByRole('button', { name: 'Increase Tea' }))
    await waitFor(() => expect(document.activeElement).toBe(field()))
    expect(field().getAttribute('inputmode')).toBe('none')
  })

  it('leaves desktop alone', () => {
    setPointer('fine')
    render(<Harness lookup={catalogue} />)
    expect(field().hasAttribute('inputmode')).toBe(false)
  })

  it('works where matchMedia does not exist', () => {
    vi.stubGlobal('matchMedia', undefined)
    render(<Harness lookup={catalogue} />)
    expect(field().hasAttribute('inputmode')).toBe(false)
  })
})

