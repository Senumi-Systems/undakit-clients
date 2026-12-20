import { useEffect, useRef, useState } from 'react'
import type { ViewComponentProps } from './registry'
import { Input } from './StudioPrimitives'
import { Search } from 'lucide-react'

type Row = Record<string, unknown>
type Notice = { kind: 'info' | 'error'; text: string }

const EDITABLE = 'input, textarea, select, [contenteditable="true"]'
const MODAL = '[role="dialog"], [aria-modal="true"]'

/** Low beep and vibration so a cashier notices a miss without looking at the screen. */
function signalMiss() {
  try {
    navigator.vibrate?.(200)
    const Context = globalThis.AudioContext
    if (!Context) return
    const audio = new Context()
    const oscillator = audio.createOscillator()
    oscillator.frequency.value = 220
    oscillator.connect(audio.destination)
    oscillator.onended = () => { void audio.close() }
    oscillator.start()
    oscillator.stop(audio.currentTime + 0.15)
  } catch { /* sound is a courtesy; never block a scan on it */ }
}

/**
 * Keeps the field focused for keyboard-wedge scanners. Focus is taken back after a pointer
 * click and when the focused control disappears, but never while a dialog is open, while
 * another field is being edited, or while the user tabs through controls.
 */
function useFocusKeeper(input: React.RefObject<HTMLInputElement | null>) {
  useEffect(() => {
    // Pointer clicks take focus from buttons; DOM changes only reclaim focus that was lost.
    const restore = (fromClick: boolean) => {
      const active = document.activeElement
      const lost = !active || active === document.body
      if (document.querySelector(MODAL) || (!lost && (!fromClick || active.matches(EDITABLE)))) return
      input.current?.focus({ preventScroll: true })
    }
    let frame = 0
    const schedule = (fromClick: boolean) => { cancelAnimationFrame(frame); frame = requestAnimationFrame(() => restore(fromClick)) }
    const onClick = (event: MouseEvent) => {
      if (event.detail > 0 && !(event.target as Element | null)?.closest?.(EDITABLE)) schedule(true)
    }
    const observer = new MutationObserver(() => schedule(false))
    observer.observe(document.body, { childList: true, subtree: true })
    document.addEventListener('click', onClick)
    input.current?.focus({ preventScroll: true })
    return () => {
      cancelAnimationFrame(frame)
      observer.disconnect()
      document.removeEventListener('click', onClick)
    }
  }, [input])
}

/** True when the primary pointer is a finger, where focusing a text field opens the on-screen keyboard. */
function useCoarsePointer(): boolean {
  const read = () => typeof globalThis.matchMedia === 'function' && globalThis.matchMedia('(pointer: coarse)').matches
  const [coarse, setCoarse] = useState(read)
  useEffect(() => {
    if (typeof globalThis.matchMedia !== 'function') return
    const query = globalThis.matchMedia('(pointer: coarse)')
    const update = () => setCoarse(query.matches)
    update()
    query.addEventListener?.('change', update)
    return () => query.removeEventListener?.('change', update)
  }, [])
  return coarse
}

/**
 * Always-focused scan or search field. With a bound lookup query, Enter resolves the typed or
 * scanned code: one exact code match, or a single result, is added through the same 'tap'
 * action the tiles use; several results are left to the tile grid by reporting a 'search'.
 * Without a lookup it only reports 'on_scan'. Field names come from the view bindings.
 */
export default function ScannerInput(props: ViewComponentProps) {
  const { config, lookup, onAction } = props
  const { term_input: termInput = '', title = '', price = '', sku, placeholder } = config.bindings ?? {}
  const [value, setValue] = useState('')
  const [notice, setNotice] = useState<Notice | null>(null)
  const inputRef = useRef<HTMLInputElement>(null)
  useFocusKeeper(inputRef)
  // On touch devices the field keeps focus for wedge scanners but declares inputmode none, so the
  // focus the keeper restores after every tap never covers the cart with a keyboard. Tapping the
  // field itself opts in to typing until it loses focus.
  const coarse = useCoarsePointer()
  const [typing, setTyping] = useState(false)
  const reopening = useRef(false)
  const missing = lookup ? Object.entries({ term_input: termInput, title, price }).filter(([, binding]) => !binding).map(([name]) => name) : []

  useEffect(() => {
    if (notice?.kind === 'error') inputRef.current?.select()
  }, [notice])

  const search = (term: string) => { void onAction('search', { value: term }) }
  const add = (row: Row) => {
    const rate = parseFloat(String(row[price])) || 0
    void onAction('tap', { name: row.name || '', product: row.name || '', product_name: row[title] || row.name || '', rate, quantity: 1, amount: rate, row })
  }

  const resolve = async (term: string) => {
    if (!lookup) {
      setValue('')
      void onAction('on_scan', { barcode: term, raw: term })
      return
    }
    // Clear at once so a scanner can send the next code while this one resolves.
    setValue('')
    setNotice(null)
    let rows: Row[]
    try {
      rows = await lookup({ [termInput]: term })
    } catch (error) {
      setValue((current) => current || term)
      setNotice({ kind: 'error', text: error instanceof Error ? error.message : 'Lookup failed' })
      return signalMiss()
    }
    const exact = sku ? rows.filter((row) => String(row[sku] ?? '') === term) : []
    const match = exact.length === 1 ? exact[0] : rows.length === 1 ? rows[0] : undefined
    if (match) {
      add(match)
      search('')
      return
    }
    setValue((current) => current || term)
    if (rows.length === 0) {
      setNotice({ kind: 'error', text: `No item for ${term}` })
      signalMiss()
    } else {
      setNotice({ kind: 'info', text: `${rows.length} matches. Pick one below.` })
      search(term)
    }
  }

  return (
    <div className="sticky top-0 z-10 bg-background p-1">
      <div className="relative">
        <Search aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 h-5 w-5 -translate-y-1/2 text-muted-foreground" />
        <Input
          ref={inputRef}
          data-scan-field
          value={value}
          disabled={missing.length > 0}
          autoComplete="off"
          autoCapitalize="off"
          spellCheck={false}
          enterKeyHint="search"
          inputMode={coarse ? (typing ? 'search' : 'none') : undefined}
          onClick={(event) => {
            if (!coarse || typing) return
            // Focus is already here, so inputmode alone would not raise the keyboard; refocus to show it.
            const element = event.currentTarget
            element.inputMode = 'search'
            setTyping(true)
            reopening.current = true
            element.blur()
            element.focus({ preventScroll: true })
            reopening.current = false
          }}
          onBlur={() => { if (!reopening.current) setTyping(false) }}
          onChange={(event) => {
            setValue(event.target.value)
            setNotice(null)
            if (lookup) search(event.target.value)
          }}
          onKeyDown={(event) => {
            const term = value.trim()
            if (event.key !== 'Enter' || event.nativeEvent.isComposing || !term) return
            event.preventDefault()
            void resolve(term)
          }}
          placeholder={placeholder || 'Scan barcode or type to search'}
          aria-label={config.label || 'Scan or search'}
          className="h-12 pl-10 text-lg"
        />
      </div>
      {missing.length > 0 && <p role="alert" className="mt-1 text-sm text-destructive">Scan field needs bindings: {missing.join(', ')}</p>}
      {notice && <p role={notice.kind === 'error' ? 'alert' : 'status'} className={notice.kind === 'error' ? 'mt-1 text-base font-medium text-destructive' : 'mt-1 text-sm text-muted-foreground'}>{notice.text}</p>}
    </div>
  )
}
