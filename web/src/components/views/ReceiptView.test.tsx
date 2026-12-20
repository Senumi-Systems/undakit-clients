// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import type { ReceiptSnapshot } from '@/lib/receipt-store'
import ReceiptView from './ReceiptView'

const h = vi.hoisted(() => ({ formats: vi.fn(), html: vi.fn(), pdf: vi.fn() }))
vi.mock('@/lib/api/print', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/api/print')>()),
  listPrintFormats: h.formats, fetchPrintHtml: h.html, fetchPrintPdf: h.pdf,
}))
vi.mock('@/lib/site-settings', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/site-settings')>()),
  useSiteSettings: () => ({ data: { currency: 'KES', currency_precision: 0 } }),
}))

const receipt: ReceiptSnapshot = {
  operationRef: 'mod~cap~record', executionId: 'exec-1', reference: 'SALE-1', total: '1730', change: '270', at: '2026-11-06T10:00:00Z',
  lines: [{ label: 'Bread', quantity: 2, amount: '1730' }], payments: [{ method: 'Cash', amount: '1730' }],
}
const meta = { name: 'sale_receipt', target: { operation: receipt.operationRef }, paper: 'a4', columns: 80, formats: ['text', 'html', 'pdf'] }

function view(onDone = vi.fn()) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  render(<QueryClientProvider client={client}><ReceiptView receipt={receipt} onDone={onDone} /></QueryClientProvider>)
  return onDone
}
const frame = () => screen.findByTitle('Print preview') as Promise<HTMLIFrameElement>

describe('receipt view', () => {
  beforeEach(() => {
    h.formats.mockResolvedValue([meta])
    h.html.mockResolvedValue('<p>printed receipt</p>')
    h.pdf.mockResolvedValue(new Blob(['%PDF'], { type: 'application/pdf' }))
  })
  afterEach(() => { cleanup(); vi.clearAllMocks(); vi.unstubAllGlobals(); delete (navigator as { canShare?: unknown }).canShare })

  it('shows the total and change, and the operation print format rendered for this execution', async () => {
    view()
    expect(screen.getByTestId('receipt-total').textContent).toMatch(/1,730/)
    expect(screen.getByTestId('tender-change').textContent).toMatch(/270/)
    expect((await frame()).getAttribute('srcdoc')).toBe('<p>printed receipt</p>')
    expect(h.formats.mock.calls[0][0]).toEqual({ operationRef: receipt.operationRef, executionId: 'exec-1' })
    expect(h.html.mock.calls[0][0]).toEqual({ format: 'sale_receipt', operationRef: receipt.operationRef, executionId: 'exec-1' })
  })

  it('prints the receipt frame', async () => {
    view()
    const print = vi.spyOn((await frame()).contentWindow as Window, 'print').mockImplementation(() => {})
    fireEvent.click(screen.getByRole('button', { name: 'Print' }))
    fireEvent.click(within(screen.getByRole('dialog', { name: 'Print' })).getByRole('button', { name: /^Print/ }))
    expect(print).toHaveBeenCalled()
  })

  it('shares the PDF through the share sheet when files are supported', async () => {
    const share = vi.fn().mockResolvedValue(undefined)
    Object.assign(navigator, { canShare: () => true, share })
    view()
    fireEvent.click(await screen.findByRole('button', { name: 'Share' }))
    fireEvent.click(within(screen.getByRole('dialog', { name: 'Share SALE-1' })).getByRole('button', { name: /^Share PDF/ }))
    await waitFor(() => expect(share).toHaveBeenCalled())
    const [data] = share.mock.calls[0]
    expect(data.files[0]).toMatchObject({ name: 'SALE-1.pdf', type: 'application/pdf' })
    expect(h.pdf.mock.calls[0][0]).toMatchObject({ format: 'sale_receipt', executionId: 'exec-1' })
  })

  it('downloads the PDF when the browser cannot share files', async () => {
    const create = vi.fn(() => 'blob:x')
    Object.assign(URL, { createObjectURL: create, revokeObjectURL: vi.fn() })
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {})
    view()
    fireEvent.click(await screen.findByRole('button', { name: 'Share' }))
    fireEvent.click(within(screen.getByRole('dialog', { name: 'Share SALE-1' })).getByRole('button', { name: /^Download PDF/ }))
    await waitFor(() => expect(click).toHaveBeenCalled())
    expect(create).toHaveBeenCalled()
  })

  it('keeps the on-screen summary when the print endpoint fails, and retries', async () => {
    h.html.mockRejectedValueOnce(new Error('boom'))
    view()
    const alert = await screen.findByText(/could not be loaded/)
    expect(alert).toBeTruthy()
    expect(screen.getByText(/Bread x 2/)).toBeTruthy()
    expect(screen.getByTestId('receipt-total').textContent).toMatch(/1,730/)
    fireEvent.click(screen.getByRole('button', { name: /Retry/ }))
    expect((await frame()).getAttribute('srcdoc')).toBe('<p>printed receipt</p>')
  })

  it('shows only the summary when the operation has no print format', async () => {
    h.formats.mockResolvedValue([])
    view()
    expect(await screen.findByText(/Bread x 2/)).toBeTruthy()
    expect(screen.queryByRole('button', { name: /Print/ })).toBeNull()
  })

  it('shows a thermal-only format at its own paper width', async () => {
    h.formats.mockResolvedValue([{ ...meta, paper: 'thermal_80', columns: 48 }])
    view()
    const sheet = (await frame()).parentElement as HTMLElement
    expect(sheet.style.width).toBe('302px')
    expect(h.html.mock.calls[0][0]).toEqual({ format: 'sale_receipt', operationRef: receipt.operationRef, executionId: 'exec-1' })
    expect(screen.queryByText(/Bread x 2/)).toBeNull()
  })

  it('finishes on the primary button, on Enter outside a control, and on Escape, but not while typing', async () => {
    const done = view()
    await frame()
    fireEvent.click(screen.getByRole('button', { name: 'New sale' }))
    expect(done).toHaveBeenCalledTimes(1)
    fireEvent.keyDown(document.body, { key: 'Enter' })
    expect(done).toHaveBeenCalledTimes(2)
    fireEvent.keyDown(document.body, { key: 'Escape' })
    expect(done).toHaveBeenCalledTimes(3)
    const field = document.createElement('input'); field.value = '6001'; document.body.appendChild(field)
    fireEvent.keyDown(field, { key: 'Enter' })
    fireEvent.keyDown(screen.getByRole('button', { name: /Print/ }), { key: 'Enter' })
    expect(done).toHaveBeenCalledTimes(3)
    field.remove()
    await act(async () => {})
  })
})

describe('refund receipt', () => {
  afterEach(() => { cleanup(); vi.clearAllMocks() })
  const refund: ReceiptSnapshot = { ...receipt, reference: 'RET-1', total: '1045', change: '0', payments: [{ method: 'Cash', amount: '1045' }] }
  const show = () => render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
    <ReceiptView receipt={refund} variant="refund" title="Return recorded" doneLabel="Done" onDone={vi.fn()} /></QueryClientProvider>)

  it('shows the refund total and method and no change-due line', () => {
    h.formats.mockReturnValue(new Promise(() => {}))
    show()
    expect(screen.getByText('Return recorded')).toBeTruthy()
    expect(screen.getByText('Refund total')).toBeTruthy()
    expect(screen.getByTestId('receipt-total').textContent).toMatch(/1,045/)
    expect(screen.getByText('Refunded in Cash')).toBeTruthy()
    expect(screen.queryByText(/change due/i)).toBeNull()
  })

  it('says the return is recorded when the printable receipt fails', async () => {
    h.formats.mockRejectedValue(new Error('down'))
    show()
    expect((await screen.findByRole('alert')).textContent).toMatch('The printable receipt could not be loaded. The return is recorded.')
  })
})
