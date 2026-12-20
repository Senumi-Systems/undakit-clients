import { useEffect, useRef, useState } from 'react'
import { Check, X } from 'lucide-react'
import { createRepeatGuard, newBarcodeReader } from '@/lib/barcode-camera'
import { Button } from './StudioPrimitives'

/** A scan that added an item: its name and the price line shown under the viewfinder. */
export interface ScanOutcome { title: string; price: string }

const SHOWN = 3
const READ_INTERVAL_MS = 150

/**
 * Continuous camera scanning over the till. Each new code calls onCode, which adds the item (or
 * returns null when nothing was added). Ticks show the last few adds; Done or Esc closes the sheet.
 * items is the sale's item count, which Done shows.
 * Only mounted where the browser can read barcodes, so the camera button is hidden elsewhere.
 */
export default function ProductScanSheet({ items, onCode, onClose }: { items: number; onCode: (code: string) => ScanOutcome | null; onClose: () => void }) {
  const video = useRef<HTMLVideoElement>(null)
  const latest = useRef(onCode)
  const [added, setAdded] = useState<ScanOutcome[]>([])
  const [announced, setAnnounced] = useState('')
  const [failed, setFailed] = useState('')

  useEffect(() => { latest.current = onCode })

  useEffect(() => {
    const node = video.current
    const reader = newBarcodeReader()
    const media = typeof navigator !== 'undefined' ? navigator.mediaDevices : undefined
    if (!node || !reader || !media) return
    const guard = createRepeatGuard()
    let stream: MediaStream | undefined
    let timer = 0
    let stopped = false
    const handle = (code: string) => {
      if (!guard(code, Date.now())) return
      const outcome = latest.current(code)
      if (!outcome) return
      setAdded((list) => [outcome, ...list])
      setAnnounced(`Added ${outcome.title}, ${outcome.price}`)
    }
    const read = async () => {
      if (stopped) return
      try {
        for (const found of await reader.detect(node)) handle(found.rawValue)
      } catch {
        // A frame the reader cannot use is skipped; the next one is read.
      }
      if (!stopped) timer = window.setTimeout(read, READ_INTERVAL_MS)
    }
    media.getUserMedia({ video: { facingMode: 'environment' } }).then((camera) => {
      if (stopped) { camera.getTracks().forEach((track) => track.stop()); return }
      stream = camera
      node.srcObject = camera
      Promise.resolve(node.play()).catch(() => undefined)
      void read()
    }).catch(() => {
      if (!stopped) setFailed('The camera is not available. Search by name, or use a scanner.')
    })
    return () => {
      stopped = true
      window.clearTimeout(timer)
      stream?.getTracks().forEach((track) => track.stop())
    }
  }, [])

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => { if (event.key === 'Escape') onClose() }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [onClose])

  return (
    <div role="dialog" aria-modal="true" aria-label="Scan with camera" className="fixed inset-0 z-50 flex flex-col bg-[#0F0F12] text-white">
      <div className="flex items-center gap-2 p-2">
        <button type="button" aria-label="Close scanner" onClick={onClose} className="inline-flex size-11 items-center justify-center rounded-lg hover:bg-white/10">
          <X aria-hidden="true" className="size-5" />
        </button>
        <strong className="flex-1 text-base">Scan</strong>
        <span className="text-xs opacity-70">Keeps scanning until you close it</span>
      </div>
      <div className="relative flex-1 overflow-hidden bg-[radial-gradient(circle_at_50%_45%,#2a2d36,#0F0F12)]">
        <video ref={video} muted playsInline aria-hidden="true" className="absolute inset-0 size-full object-cover" />
        <div className="absolute inset-x-[12%] top-[30%] h-[26%] rounded-2xl border-[3px] border-[#6495ED]" />
        <span className="absolute inset-x-[14%] top-[43%] h-0.5 bg-[#E5484D] animate-[ws-shim_1.4s_linear_infinite] motion-reduce:animate-none" />
        <p className="absolute inset-x-0 top-[60%] m-0 text-center text-sm opacity-85">Point at a barcode</p>
        {failed && <p role="alert" className="absolute inset-x-4 top-4 m-0 rounded-lg bg-black/60 p-3 text-sm">{failed}</p>}
      </div>
      <ul className="space-y-2 px-3 pb-2">
        {added.slice(0, SHOWN).map((outcome, index) => (
          <li key={`${outcome.title}-${added.length - index}`} className="flex items-center gap-3 rounded-xl bg-white/12 px-3 py-2.5">
            <Check aria-hidden="true" className="size-4 shrink-0 text-[#7FD69B]" />
            <span className="min-w-0 flex-1 truncate text-sm">{outcome.title}</span>
            <strong className="shrink-0 tabular-nums">{outcome.price}</strong>
          </li>
        ))}
      </ul>
      <p role="status" aria-live="polite" className="sr-only">{announced}</p>
      <div className="px-3 pb-4">
        <Button type="button" block className="bg-white text-[#0F0F12] hover:bg-white/90" onClick={onClose}>{`Done · ${items} items`}</Button>
      </div>
      <p className="m-0 px-3 pb-3 text-xs opacity-65">Uses the browser’s barcode reader where available. If it isn’t, this button is hidden and cashiers use a Bluetooth scanner or the Assistant app.</p>
    </div>
  )
}
