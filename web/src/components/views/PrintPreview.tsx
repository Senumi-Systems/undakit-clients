import { useCallback, useEffect, useRef, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Download, FileText, Printer, Share2, ZoomIn, ZoomOut } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Kbd } from '@/components/ui/kbd'
import { fetchPrintHtml, type PrintTarget } from '@/lib/api/print'
import { canSharePdf, docxFileName, pdfFileName, saveDocx, savePdf, sharePdf } from '@/lib/print-share'
import { measureFrame } from './print-frame'

const ZOOM_MIN = 50
const ZOOM_MAX = 200
const ZOOM_STEP = 25
/** A4 sheet width at 100 %, px. A4 is 210 x 297 mm, so the height follows the ratio. */
const A4_WIDTH = 560
/** Thermal paper width at 100 %, px (58 mm and 80 mm at 96 dpi), and its height at 100 %. Thermal formats keep their own width. */
const THERMAL_WIDTH: Record<string, number> = { thermal_58: 219, thermal_80: 302 }
const THERMAL_HEIGHT = 480
const PAPER_LABEL: Record<string, string> = { a4: 'A4', thermal_58: '58 mm', thermal_80: '80 mm' }

const isTyping = (target: EventTarget | null) =>
  target instanceof HTMLElement && (target.isContentEditable || target.closest('input, textarea, select, [contenteditable="true"]') !== null)

type Panel = 'print' | 'share' | null

interface PrintPreviewProps {
  /** The record or operation receipt the print format renders. */
  target: PrintTarget
  /** Reference shown in the PDF file name, for example an invoice or receipt number. */
  reference?: string
  /** Engine paper of the print format (a4, thermal_58, thermal_80). Sets the sheet; the Print panel shows it and offers no choice. */
  paper?: string
}

/**
 * Shows a record or receipt as the Engine renders its print format, on a white sheet: A4 at the A4 ratio,
 * thermal formats at their own paper width. Zoom + and - keys, Ctrl+P opens Print, Esc closes the panel.
 * Reprint re-renders by the same reference.
 */
export default function PrintPreview({ target, reference, paper }: PrintPreviewProps) {
  const frame = useRef<HTMLIFrameElement>(null)
  const printTrigger = useRef<HTMLButtonElement>(null)
  const panel = useRef<HTMLDivElement>(null)
  const [zoom, setZoom] = useState(100)
  const [pop, setPop] = useState<Panel>(null)
  const [busy, setBusy] = useState(false)
  const [frameHeight, setFrameHeight] = useState<number | null>(null)
  const [actionError, setActionError] = useState('')
  const q = useQuery({
    queryKey: ['print', target],
    queryFn: ({ signal }) => fetchPrintHtml(target, signal),
    retry: false,
    staleTime: 0,
    gcTime: 0,
  })
  const html = q.data ?? null
  const queryError = q.error instanceof Error ? q.error.message : q.error ? 'Print failed' : ''
  const error = actionError || queryError
  const zoomBy = useCallback((delta: number) => setZoom((z) => Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, z + delta))), [])
  const printFrame = useCallback(() => frame.current?.contentWindow?.print(), [])
  const remeasure = useCallback(() => setFrameHeight(measureFrame(frame.current)), [])
  const closePanel = useCallback(() => {
    setPop(null)
    printTrigger.current?.focus()
  }, [])

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.defaultPrevented) return
      if (event.key === 'Escape' && pop) {
        event.preventDefault()
        closePanel()
      } else if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'p') {
        event.preventDefault()
        setPop('print')
      } else if (!isTyping(event.target)) {
        if (event.key === '+' || event.key === '=') zoomBy(ZOOM_STEP)
        else if (event.key === '-' || event.key === '_' || event.key === '−') zoomBy(-ZOOM_STEP)
      }
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [pop, closePanel, zoomBy])

  // Zoom changes the frame width, which reflows the receipt; the frame's resize re-measures it.
  useEffect(() => {
    const el = frame.current
    if (!el || typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(remeasure)
    observer.observe(el)
    return () => observer.disconnect()
  }, [html, remeasure])

  useEffect(() => {
    if (pop) panel.current?.querySelector<HTMLButtonElement>('button:not(:disabled)')?.focus()
  }, [pop])

  async function run(action: () => Promise<void>) {
    if (busy) return
    setBusy(true); setActionError('')
    try { await action() } catch (cause) {
      if (!(cause instanceof DOMException && cause.name === 'AbortError')) setActionError('The document could not be prepared. Try again.')
    } finally { setBusy(false) }
  }

  const name = pdfFileName(reference)
  const wordName = docxFileName(reference)
  const title = reference ? `Document ${reference}` : 'Document'
  const thermal = paper ? THERMAL_WIDTH[paper] : undefined
  const sheetWidth = Math.round(((thermal ?? A4_WIDTH) * zoom) / 100)

  return (
    <div className="space-y-3">
      <div className="relative flex flex-wrap items-center gap-2">
        <div role="group" aria-label="Zoom" className="inline-flex items-center rounded-lg border border-ws-line-2 bg-ws-paper">
          <button type="button" aria-label="Zoom out" disabled={zoom <= ZOOM_MIN} onClick={() => zoomBy(-ZOOM_STEP)} className="inline-flex size-8 items-center justify-center text-ws-ink disabled:text-ws-ink-3 touch:size-11">
            <ZoomOut className="size-4" aria-hidden="true" />
          </button>
          <span aria-live="polite" className="w-12 text-center text-[13px] font-semibold tabular-nums">{zoom}%</span>
          <button type="button" aria-label="Zoom in" disabled={zoom >= ZOOM_MAX} onClick={() => zoomBy(ZOOM_STEP)} className="inline-flex size-8 items-center justify-center text-ws-ink disabled:text-ws-ink-3 touch:size-11">
            <ZoomIn className="size-4" aria-hidden="true" />
          </button>
        </div>
        <Button ref={printTrigger} variant="outline" size="sm" aria-haspopup="dialog" aria-expanded={pop === 'print'} onClick={() => setPop(pop === 'print' ? null : 'print')}>
          <Printer className="size-4" aria-hidden="true" />Print
        </Button>
        <Button variant="outline" size="sm" aria-haspopup="dialog" aria-expanded={pop === 'share'} disabled={html === null} onClick={() => setPop(pop === 'share' ? null : 'share')}><Share2 className="size-4" aria-hidden="true" />Share</Button>
        <Button size="sm" disabled={html === null || busy} onClick={() => void run(() => savePdf(target, name))}><Download className="size-4" aria-hidden="true" />PDF</Button>
        <Button variant="outline" size="sm" disabled={html === null || busy} onClick={() => void run(() => saveDocx(target, wordName))}><FileText className="size-4" aria-hidden="true" />Word</Button>
        {pop === 'share' && (
          <div ref={panel} role="dialog" aria-label={reference ? `Share ${reference}` : 'Share'} className="absolute right-0 top-full z-30 mt-2 flex w-[340px] max-w-full flex-col gap-2.5 rounded-xl border border-ws-line bg-ws-paper p-3.5 shadow-[0_18px_48px_var(--ws-shade-3)]">
            <strong className="text-sm">{reference ? `Share ${reference}` : 'Share'}</strong>
            <button
              type="button"
              disabled={busy}
              onClick={() => { setPop(null); void run(() => sharePdf(target, name, title)) }}
              className="flex min-h-12 w-full items-center gap-2.5 rounded-lg border border-ws-line px-2.5 text-left text-ws-ink touch:min-h-12"
            >
              <Share2 className="size-4 shrink-0" aria-hidden="true" />
              <span className="flex min-w-0 flex-col">
                <strong className="text-[13px]">{canSharePdf() ? 'Share PDF' : 'Download PDF'}</strong>
                <span className="text-xs text-ws-ink-3">{canSharePdf() ? 'Your device sends it to the person you choose.' : 'Saves the PDF to this device.'}</span>
              </span>
            </button>
            {/* TODO(design-data): WhatsApp, email and expiring-link rows need Engine document share endpoints. The Engine has none, so they are not drawn. */}
          </div>
        )}
        {pop === 'print' && (
          <div ref={panel} role="dialog" aria-label="Print" className="absolute right-0 top-full z-30 mt-2 flex w-[300px] max-w-full flex-col gap-2.5 rounded-xl border border-ws-line bg-ws-paper p-3.5 shadow-[0_18px_48px_var(--ws-shade-3)]">
            <strong className="text-sm">Print</strong>
            <div className="flex items-center justify-between text-[13px]">
              <span className="font-semibold text-ws-ink-2">Paper</span>
              <span className="font-semibold">{(paper && PAPER_LABEL[paper]) || 'A4'}</span>
            </div>
            <div className="flex justify-end gap-2">
              <Button variant="outline" size="sm" onClick={closePanel}>Cancel</Button>
              <Button size="sm" disabled={html === null} onClick={() => { setPop(null); printFrame() }}>Print<Kbd keys={['Ctrl', 'P']} inverse /></Button>
            </div>
          </div>
        )}
      </div>
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
      <div className="overflow-auto rounded-ws-card border border-ws-line bg-ws-surface-2 p-4 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {html !== null && (
          <div className="mx-auto bg-white shadow-[0_1px_2px_var(--ws-shade-2)]" style={{ width: sheetWidth, aspectRatio: thermal ? undefined : '210 / 297' }}>
            <iframe
              ref={frame}
              title="Print preview"
              sandbox="allow-modals allow-same-origin"
              scrolling="no"
              srcDoc={html}
              onLoad={remeasure}
              className="block w-full border-0"
              style={thermal ? { height: frameHeight ?? Math.round((THERMAL_HEIGHT * zoom) / 100), overflow: 'hidden' } : { height: '100%' }}
            />
          </div>
        )}
      </div>
    </div>
  )
}
