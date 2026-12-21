// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import PrintPreview from './PrintPreview'
import { measureFrame } from './print-frame'

const h = vi.hoisted(() => ({ html: vi.fn(), pdf: vi.fn(), docx: vi.fn() }))
vi.mock('@/lib/api/print', async (importOriginal) => ({ ...(await importOriginal<typeof import('@/lib/api/print')>()), fetchPrintHtml: h.html, fetchPrintPdf: h.pdf, fetchPrintDocx: h.docx }))

const target = { format: 'invoice', record: 'Sales Invoice', name: 'INV-0418' }
const show = (paper?: string) => render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><PrintPreview target={target} reference="INV-0418" paper={paper} /></QueryClientProvider>)
const sheet = () => screen.findByTitle('Print preview').then((frame) => frame.parentElement as HTMLElement)

type StubFrame = Parameters<typeof measureFrame>[0]
const stubFrame = (doc: unknown, height = '480px') => ({ contentDocument: doc, style: { height } }) as unknown as StubFrame

describe('measureFrame', () => {
  it.each([
    { name: 'a same-origin frame reports the rendered receipt height', frame: stubFrame({ documentElement: { scrollHeight: 812 } }), want: 812 },
    { name: 'a cross-origin frame (no document) cannot be measured', frame: stubFrame(null), want: null },
    { name: 'a frame with an empty document reports nothing', frame: stubFrame({ documentElement: { scrollHeight: 0 } }), want: null },
    { name: 'a missing frame reports nothing', frame: null, want: null },
  ])('$name', ({ frame, want }) => {
    expect(measureFrame(frame)).toBe(want)
  })

  it('collapses the frame while measuring and restores its height', () => {
    const seen: string[] = []
    const stub = { style: { height: '480px' }, contentDocument: { documentElement: { get scrollHeight() { seen.push(stub.style.height); return 300 } } } }
    expect(measureFrame(stub as unknown as StubFrame)).toBe(300)
    expect(seen).toEqual(['0px'])
    expect(stub.style.height).toBe('480px')
  })
})

describe('print preview', () => {
  beforeEach(() => {
    h.html.mockResolvedValue('<p>invoice</p>')
    h.pdf.mockResolvedValue(new Blob(['%PDF'], { type: 'application/pdf' }))
    h.docx.mockResolvedValue(new Blob(['PK'], { type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' }))
  })
  afterEach(() => { cleanup(); vi.clearAllMocks(); vi.unstubAllGlobals(); delete (navigator as { canShare?: unknown }).canShare; delete (navigator as { share?: unknown }).share })

  it('draws the Engine output on an A4 sheet at 100 percent', async () => {
    show('a4')
    const paper = await sheet()
    expect(paper.style.width).toBe('560px')
    expect(paper.style.aspectRatio).toBe('210 / 297')
    expect(screen.getByText('100%')).toBeTruthy()
  })

  it('gives the thermal frame no scrollbar of its own', async () => {
    show('thermal_80')
    const frameEl = await screen.findByTitle('Print preview')
    expect(frameEl.getAttribute('scrolling')).toBe('no')
    expect((frameEl as HTMLIFrameElement).style.overflow).toBe('hidden')
  })

  it.each([
    { paper: 'thermal_80', width: '302px', label: '80 mm' },
    { paper: 'thermal_58', width: '219px', label: '58 mm' },
  ])('draws a $paper format at its own paper width, zooms it, and shows the format paper in the Print panel', async ({ paper, width, label }) => {
    show(paper)
    const sheetEl = await sheet()
    expect(sheetEl.style.width).toBe(width)
    expect(sheetEl.style.aspectRatio).toBe('')
    fireEvent.click(screen.getByRole('button', { name: 'Zoom in' }))
    expect((await sheet()).style.width).toBe(`${Math.round(parseInt(width) * 1.25)}px`)
    fireEvent.click(screen.getByRole('button', { name: 'Print' }))
    const panel = screen.getByRole('dialog', { name: 'Print' })
    expect(panel.textContent).toContain(label)
    expect(within(panel).queryByRole('combobox')).toBeNull()
    expect(within(panel).queryByRole('radio')).toBeNull()
  })

  it('zooms with the buttons and the + and - keys, within 50 to 200 percent', async () => {
    show()
    await sheet()
    fireEvent.click(screen.getByRole('button', { name: 'Zoom in' }))
    expect(screen.getByText('125%')).toBeTruthy()
    fireEvent.keyDown(document.body, { key: '+' })
    expect(screen.getByText('150%')).toBeTruthy()
    fireEvent.keyDown(document.body, { key: '−' })
    expect(screen.getByText('125%')).toBeTruthy()
    for (let i = 0; i < 10; i++) fireEvent.keyDown(document.body, { key: '-' })
    expect(screen.getByText('50%')).toBeTruthy()
    expect((screen.getByRole('button', { name: 'Zoom out' }) as HTMLButtonElement).disabled).toBe(true)
    expect((await sheet()).style.width).toBe('280px')
  })

  it('opens the print panel with Print, prints from it, and closes it on Escape', async () => {
    show('a4')
    const frame = await screen.findByTitle('Print preview') as HTMLIFrameElement
    const print = vi.spyOn(frame.contentWindow as Window, 'print').mockImplementation(() => {})
    fireEvent.click(screen.getByRole('button', { name: 'Print' }))
    const panel = screen.getByRole('dialog', { name: 'Print' })
    expect(panel.textContent).toContain('A4')
    expect(screen.queryByLabelText(/copies/i)).toBeNull()
    expect(screen.queryByRole('checkbox')).toBeNull()
    fireEvent.click(within(panel).getByRole('button', { name: /^Print/ }))
    expect(print).toHaveBeenCalledTimes(1)
    expect(screen.queryByRole('dialog', { name: 'Print' })).toBeNull()
    fireEvent.keyDown(document.body, { key: 'p', ctrlKey: true })
    expect(screen.getByRole('dialog', { name: 'Print' })).toBeTruthy()
    fireEvent.keyDown(document.body, { key: 'Escape' })
    expect(screen.queryByRole('dialog', { name: 'Print' })).toBeNull()
  })

  it('does not zoom while typing', async () => {
    show()
    await sheet()
    const field = document.createElement('input'); document.body.appendChild(field)
    fireEvent.keyDown(field, { key: '+' })
    expect(screen.getByText('100%')).toBeTruthy()
    field.remove()
  })

  it('shares the PDF from the share panel through the system sheet and closes it', async () => {
    const share = vi.fn().mockResolvedValue(undefined)
    Object.assign(navigator, { canShare: () => true, share })
    show()
    await sheet()
    fireEvent.click(screen.getByRole('button', { name: 'Share' }))
    const panel = screen.getByRole('dialog', { name: 'Share INV-0418' })
    expect(panel.textContent).not.toMatch(/WhatsApp|Email|link/i)
    fireEvent.click(within(panel).getByRole('button', { name: /^Share PDF/ }))
    await waitFor(() => expect(share).toHaveBeenCalled())
    expect(share.mock.calls[0][0].files[0]).toMatchObject({ name: 'INV-0418.pdf', type: 'application/pdf' })
    expect(screen.queryByRole('dialog', { name: 'Share INV-0418' })).toBeNull()
    expect(h.pdf.mock.calls[0][0]).toEqual(target)
  })

  it('downloads the PDF from the share panel when files cannot be shared', async () => {
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {})
    Object.assign(URL, { createObjectURL: vi.fn(() => 'blob:x'), revokeObjectURL: vi.fn() })
    show()
    await sheet()
    fireEvent.click(screen.getByRole('button', { name: 'Share' }))
    fireEvent.click(within(screen.getByRole('dialog', { name: 'Share INV-0418' })).getByRole('button', { name: /^Download PDF/ }))
    await waitFor(() => expect(click).toHaveBeenCalled())
  })

  it('downloads a DOCX copy of the Engine-rendered document', async () => {
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {})
    Object.assign(URL, { createObjectURL: vi.fn(() => 'blob:docx'), revokeObjectURL: vi.fn() })
    show()
    await sheet()
    fireEvent.click(screen.getByRole('button', { name: 'Word' }))
    await waitFor(() => expect(click).toHaveBeenCalled())
    expect(h.docx).toHaveBeenCalledWith(target)
  })
})
