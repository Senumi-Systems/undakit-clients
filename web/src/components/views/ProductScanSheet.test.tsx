// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import ProductScanSheet, { type ScanOutcome } from './ProductScanSheet'

const h = vi.hoisted(() => ({ reads: [] as string[][], getUserMedia: vi.fn() }))

class FakeDetector {
  detect() {
    const next = h.reads.shift() ?? []
    return Promise.resolve(next.map((rawValue) => ({ rawValue })))
  }
}

const track = () => ({ stop: vi.fn() })
const sheet = (onCode: (code: string) => ScanOutcome | null = () => ({ title: 'Jogoo maize flour 2 kg', price: 'KES 160' }), items = 0) => {
  const onClose = vi.fn()
  render(<ProductScanSheet items={items} onCode={onCode} onClose={onClose} />)
  return { onClose }
}

describe('camera scan sheet', () => {
  beforeEach(() => {
    h.reads = []
    h.getUserMedia.mockResolvedValue({ getTracks: () => [track()] })
    ;(window as unknown as { BarcodeDetector: unknown }).BarcodeDetector = FakeDetector
    Object.defineProperty(navigator, 'mediaDevices', { value: { getUserMedia: h.getUserMedia }, configurable: true })
  })
  afterEach(() => {
    cleanup()
    delete (window as unknown as { BarcodeDetector?: unknown }).BarcodeDetector
    Reflect.deleteProperty(navigator, 'mediaDevices')
  })

  it('shows the viewfinder copy and the live count, and closes on Done or Escape', async () => {
    const { onClose } = sheet()
    expect(screen.getByRole('dialog', { name: 'Scan with camera' })).toBeTruthy()
    expect(screen.getByText('Point at a barcode')).toBeTruthy()
    expect(screen.getByText('Keeps scanning until you close it')).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Done · 0 items' })).toBeTruthy()
    expect(screen.getByText(/^Uses the browser’s barcode reader/)).toBeTruthy()
    await waitFor(() => expect(h.getUserMedia).toHaveBeenCalledWith({ video: { facingMode: 'environment' } }))
    fireEvent.click(screen.getByRole('button', { name: 'Done · 0 items' }))
    expect(onClose).toHaveBeenCalledTimes(1)
    fireEvent.keyDown(document, { key: 'Escape' })
    expect(onClose).toHaveBeenCalledTimes(2)
  })

  it('adds one item per distinct scan, ticks each, and announces it politely', async () => {
    const onCode = vi.fn((code: string) => ({ title: code === 'A1' ? 'Jogoo maize flour 2 kg' : 'Sugar brown 1 kg', price: 'KES 160' }))
    h.reads = [['A1'], ['A1'], ['A1'], ['B2']]
    sheet(onCode, 6)
    await waitFor(() => expect(onCode).toHaveBeenCalledTimes(2))
    expect(screen.getByRole('button', { name: 'Done · 6 items' })).toBeTruthy()
    expect(onCode.mock.calls.map(([code]) => code)).toEqual(['A1', 'B2'])
    expect(screen.getByText('Sugar brown 1 kg')).toBeTruthy()
    expect(screen.getByText('Jogoo maize flour 2 kg')).toBeTruthy()
    expect(screen.getByText(/^Added Sugar brown 1 kg/)).toBeTruthy()
  })

  it('does not tick a scan the till refused', async () => {
    const onCode = vi.fn(() => null)
    h.reads = [['OUT1']]
    sheet(onCode)
    await waitFor(() => expect(onCode).toHaveBeenCalledWith('OUT1'))
    expect(screen.getByRole('button', { name: 'Done · 0 items' })).toBeTruthy()
  })

  it('says so when the camera is refused, and still closes', async () => {
    h.getUserMedia.mockRejectedValueOnce(new DOMException('denied', 'NotAllowedError'))
    const { onClose } = sheet()
    expect((await screen.findByRole('alert')).textContent).toMatch(/camera is not available/)
    fireEvent.click(screen.getByRole('button', { name: 'Done · 0 items' }))
    expect(onClose).toHaveBeenCalled()
  })
})
