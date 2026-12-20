// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { renderToStaticMarkup } from 'react-dom/server'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { Upload } from './upload'
import type { UploadRules } from '@/lib/upload-rules'

const mocks = vi.hoisted(() => ({ send: vi.fn() }))
vi.mock('@/lib/api/files', () => ({ uploadFileWithProgress: mocks.send }))

afterEach(() => {
  cleanup()
  mocks.send.mockReset()
})

const rules: UploadRules = { extensions: ['pdf', 'jpg', 'png'], formatsLabel: 'PDF, JPG or PNG', maxBytes: 10 * 1024 * 1024, maxFiles: 5 }

describe('Upload', () => {
  it.each([
    { name: 'real file input carries the accept list and multiple', contains: ['type="file"', 'accept=".pdf,.jpg,.png"', 'multiple=""'] },
    { name: 'choose button is a label for the input', contains: ['Choose files</label>'] },
    { name: 'hint states formats, size and count before anything fails', contains: ['PDF, JPG or PNG. Up to 10 MB each, 5 files per field.'] },
    { name: 'zone title is the caller label', contains: ['Add delivery notes or receipts'] },
    { name: 'no file list until a file is added', absent: ['aria-label="Files"'] },
  ])('$name', ({ contains = [], absent = [] }) => {
    const html = renderToStaticMarkup(<Upload zoneTitle="Add delivery notes or receipts" fieldtype="attach" rules={rules} />)
    for (const text of contains) expect(html).toContain(text)
    for (const text of absent) expect(html).not.toContain(text)
  })

  it('caller accept and hint replace the rule-derived ones', () => {
    const html = renderToStaticMarkup(<Upload zoneTitle="Add a file" fieldtype="attach" rules={rules} accept=".pdf,image/*" hint="PDF or an image" />)
    expect(html).toContain('accept=".pdf,image/*"')
    expect(html).toContain('PDF or an image')
    expect(html).not.toContain('.jpg')
  })

  it('refuses a file through the caller check before anything is sent', async () => {
    const check = vi.fn(() => 'Please choose a PDF.')
    render(<Upload zoneTitle="Add a file" fieldtype="attach" accept=".pdf" check={check} />)
    const input = document.querySelector('input[type="file"]') as HTMLInputElement
    fireEvent.change(input, { target: { files: [new File(['x'], 'stock.xlsx', { type: 'application/vnd.ms-excel' })] } })
    expect(check).toHaveBeenCalledWith(expect.objectContaining({ name: 'stock.xlsx' }), 0)
    expect(await screen.findByText('Please choose a PDF.')).toBeTruthy()
    expect(mocks.send).not.toHaveBeenCalled()
  })
})
