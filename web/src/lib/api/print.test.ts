import { beforeEach, describe, expect, it, vi } from 'vitest'

const { getText, get, getBlob } = vi.hoisted(() => ({ getText: vi.fn(), get: vi.fn(), getBlob: vi.fn() }))
vi.mock('./client', () => ({ api: { getText, get, getBlob } }))

import { fetchPrintDocx, fetchPrintHtml, fetchPrintPdf, listPrintFormats, printParams, toPrintTarget } from './print'

describe('print api', () => {
  beforeEach(() => vi.clearAllMocks())

  it('builds record params', () => {
    expect(printParams({ format: 'f', record: 'R', name: 'N-1' }, 'html')).toEqual({ as: 'html', record: 'R', name: 'N-1' })
  })

  it('renders a receipt by reference through the shared client', async () => {
    getText.mockResolvedValue('<p>ok</p>')
    await expect(fetchPrintHtml({ format: 'my fmt', operationRef: 'op@1', executionId: 'e1' })).resolves.toBe('<p>ok</p>')
    expect(getText).toHaveBeenCalledWith('/api/v1/print/my%20fmt', { as: 'html', operation_ref: 'op@1', execution_id: 'e1' }, undefined)
  })

  it('fetches the same receipt as a PDF blob', async () => {
    const blob = new Blob(['%PDF'])
    getBlob.mockResolvedValue(blob)
    await expect(fetchPrintPdf({ format: 'f', operationRef: 'op@1', executionId: 'e1' })).resolves.toBe(blob)
    expect(getBlob).toHaveBeenCalledWith('/api/v1/print/f', { as: 'pdf', operation_ref: 'op@1', execution_id: 'e1' }, undefined)
  })

  it('fetches the same record as a Word document blob', async () => {
    const blob = new Blob(['PK'])
    getBlob.mockResolvedValue(blob)
    await expect(fetchPrintDocx({ format: 'f', record: 'R', name: 'N-1' })).resolves.toBe(blob)
    expect(getBlob).toHaveBeenCalledWith('/api/v1/print/f', { as: 'docx', record: 'R', name: 'N-1' }, undefined)
  })
})

describe('listPrintFormats', () => {
  it('queries by record and by operation ref, and binds the returned name', async () => {
    const meta = [{ name: 'fmt_a', target: { record: 'R' }, paper: 'a4', columns: 80, formats: ['text'] }]
    const spy = get.mockResolvedValue(meta)
    await expect(listPrintFormats({ record: 'R', name: 'R-1' })).resolves.toEqual(meta)
    expect(spy).toHaveBeenLastCalledWith('/api/v1/print-formats', { record: 'R' }, undefined)
    await listPrintFormats({ operationRef: 'op@1', executionId: 'e' })
    expect(spy).toHaveBeenLastCalledWith('/api/v1/print-formats', { operation_ref: 'op@1' }, undefined)
    expect(toPrintTarget('fmt_a', { record: 'R', name: 'R-1' })).toEqual({ format: 'fmt_a', record: 'R', name: 'R-1' })
  })
})
