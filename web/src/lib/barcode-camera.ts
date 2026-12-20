/** Camera barcode reading through the browser's BarcodeDetector, where the browser offers it with a camera. */

export interface DetectedBarcode { rawValue: string }
export interface BarcodeReader { detect(source: ImageBitmapSource): Promise<DetectedBarcode[]> }
export type BarcodeReaderConstructor = new (options: { formats: string[] }) => BarcodeReader

/** The formats a till sees on retail packs; the browser reads only these. */
export const BARCODE_FORMATS = ['ean_13', 'ean_8', 'upc_a', 'upc_e', 'code_128', 'code_39', 'qr_code']

function readerConstructor(): BarcodeReaderConstructor | undefined {
  if (typeof window === 'undefined') return undefined
  return (window as unknown as { BarcodeDetector?: BarcodeReaderConstructor }).BarcodeDetector
}

/** True when the camera button can work here; otherwise the button is not drawn at all. */
export function cameraScanSupported(): boolean {
  return readerConstructor() !== undefined && typeof navigator !== 'undefined' && typeof navigator.mediaDevices?.getUserMedia === 'function'
}

/** A new reader for the camera, or undefined where the browser has none. */
export function newBarcodeReader(): BarcodeReader | undefined {
  const Reader = readerConstructor()
  return Reader ? new Reader({ formats: BARCODE_FORMATS }) : undefined
}

/**
 * Lets one scan through per code: a code still in view counts once. Every sighting restarts the
 * window, so a code held under the camera adds one item, and the same code scanned again after
 * the window adds another.
 */
export function createRepeatGuard(windowMs = 1500) {
  let last: { code: string; at: number } | null = null
  return (code: string, now: number): boolean => {
    const repeat = last !== null && last.code === code && now - last.at < windowMs
    last = { code, at: now }
    return !repeat
  }
}
