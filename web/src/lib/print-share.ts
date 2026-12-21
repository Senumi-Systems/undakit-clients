import { fetchPrintDocx, fetchPrintPdf, type PrintTarget } from '@/lib/api/print'

/** Name of the PDF file for a printed reference (receipt number, invoice number). */
export function pdfFileName(reference?: string): string {
  return `${reference || 'document'}.pdf`
}

/** Name of the Word document for a printed reference. */
export function docxFileName(reference?: string): string {
  return `${reference || 'document'}.docx`
}

function downloadFile(file: File) {
  const url = URL.createObjectURL(file)
  const link = document.createElement('a')
  link.href = url
  link.download = file.name
  document.body.appendChild(link)
  link.click()
  link.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

/** True when the browser can share a PDF file through the system share sheet. */
export function canSharePdf(): boolean {
  return typeof navigator !== 'undefined' && typeof navigator.canShare === 'function' && typeof File !== 'undefined'
    && navigator.canShare({ files: [new File([], 'probe.pdf', { type: 'application/pdf' })] })
}

async function renderPdf(target: PrintTarget, name: string): Promise<File> {
  return new File([await fetchPrintPdf(target)], name, { type: 'application/pdf' })
}

/** Saves the Engine-rendered PDF to the device. */
export async function savePdf(target: PrintTarget, name: string): Promise<void> {
  downloadFile(await renderPdf(target, name))
}

/** Saves the Engine-rendered Word document to the device. */
export async function saveDocx(target: PrintTarget, name: string): Promise<void> {
  const blob = await fetchPrintDocx(target)
  downloadFile(new File([blob], name, { type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' }))
}

/** Hands the Engine-rendered PDF to the system share sheet; downloads it where files cannot be shared. */
export async function sharePdf(target: PrintTarget, name: string, title: string): Promise<void> {
  const file = await renderPdf(target, name)
  if (canSharePdf()) await navigator.share({ files: [file], title })
  else downloadFile(file)
}
