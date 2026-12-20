// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cameraScanSupported, createRepeatGuard, newBarcodeReader } from './barcode-camera'

afterEach(() => {
  delete (window as unknown as { BarcodeDetector?: unknown }).BarcodeDetector
  Reflect.deleteProperty(navigator, 'mediaDevices')
})

describe('camera scan support', () => {
  it.each([
    ['no barcode reader and no camera', false, false],
    ['a barcode reader without a camera', true, false],
    ['a camera without a barcode reader', false, true],
  ])('is off with %s', (_name, reader, camera) => {
    if (reader) (window as unknown as { BarcodeDetector: unknown }).BarcodeDetector = class {}
    if (camera) Object.defineProperty(navigator, 'mediaDevices', { value: { getUserMedia: vi.fn() }, configurable: true })
    expect(cameraScanSupported()).toBe(false)
    expect(newBarcodeReader() !== undefined).toBe(reader)
  })

  it('is on with a barcode reader and a camera, and the reader asks for the retail formats', () => {
    const detect = vi.fn()
    const ctor = vi.fn(function Reader() { return { detect } })
    ;(window as unknown as { BarcodeDetector: unknown }).BarcodeDetector = ctor
    Object.defineProperty(navigator, 'mediaDevices', { value: { getUserMedia: vi.fn() }, configurable: true })
    expect(cameraScanSupported()).toBe(true)
    newBarcodeReader()
    expect(ctor).toHaveBeenCalledWith({ formats: expect.arrayContaining(['ean_13', 'code_128', 'qr_code']) })
  })
})

describe('repeat guard', () => {
  it.each([
    ['a first code', [['A', 0]], [true]],
    ['the same code again within the window', [['A', 0], ['A', 500]], [true, false]],
    ['a code held in view: every sighting restarts the window', [['A', 0], ['A', 1000], ['A', 2000], ['A', 3000]], [true, false, false, false]],
    ['the same code after the window is quiet', [['A', 0], ['A', 1600]], [true, true]],
    ['a different code straight after', [['A', 0], ['B', 100]], [true, true]],
  ])('%s', (_name, sightings, expected) => {
    const accept = createRepeatGuard(1500)
    expect(sightings.map(([code, at]) => accept(code as string, at as number))).toEqual(expected)
  })
})
