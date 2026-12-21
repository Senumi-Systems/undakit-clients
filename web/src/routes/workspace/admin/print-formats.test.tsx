// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { createElement } from 'react'
import type { ReactNode } from 'react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { DocType } from '@/types/undakit'
import type { PrintFormatDraft } from '@/lib/api/print'
import AdminPrintFormatsPage from './print-formats'

const mocks = vi.hoisted(() => ({ doctypes: vi.fn<() => Promise<DocType[]>>(), head: vi.fn<() => Promise<{ snapshot: Record<string, unknown> }>>(), save: vi.fn<(format: PrintFormatDraft) => Promise<{ version_num: number }>>() }))
vi.mock('@tanstack/react-router', () => ({ Link: ({ children, to }: { children: ReactNode; to: string }) => createElement('a', { href: to }, children) }))
vi.mock('@/lib/api/system', () => ({ fetchDoctypes: mocks.doctypes, fetchConfigHeadSnapshot: mocks.head }))
vi.mock('@/lib/api/print', () => ({ savePrintFormatDraft: mocks.save }))

const task = {
  name: 'Service Request', module: 'Operations', is_submittable: false, is_child_table: false, is_single: false,
  track_changes: true, title_field: 'subject', search_fields: 'subject', sort_field: 'modified', sort_order: 'DESC',
  description: '', fields: [{ fieldname: 'subject', fieldtype: 'Data', label: 'Subject', options: '', reqd: true, unique: false, default: '', hidden: false, read_only: false, bold: false, in_list_view: true, in_standard_filter: false, search_index: false, description: '', depends_on: '', mandatory_depends_on: '', constraints: null, renamed_from: '' }],
} satisfies DocType

function renderPage() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(<QueryClientProvider client={client}><AdminPrintFormatsPage /></QueryClientProvider>)
}

beforeEach(() => {
  mocks.doctypes.mockResolvedValue([task])
  mocks.head.mockResolvedValue({ snapshot: { print_formats: [] } })
  mocks.save.mockResolvedValue({ version_num: 4 })
})
afterEach(() => { cleanup(); vi.clearAllMocks() })

describe('document template designer', () => {
  it('offers field insertion, safe sample preview, and saves a versioned draft', async () => {
    renderPage()
    const editor = await screen.findByRole('textbox', { name: 'Word block 1 content' })
    fireEvent.click(screen.getByRole('button', { name: 'Subject' }))
    expect(editor instanceof HTMLTextAreaElement ? editor.value : '').toContain('{{ .doc.subject }}')
    expect(screen.getByTitle('Sample document preview').getAttribute('sandbox')).toBe('')
    fireEvent.click(screen.getByRole('button', { name: 'Save draft' }))
    await waitFor(() => { expect(mocks.save).toHaveBeenCalled() })
    const savedCall = mocks.save.mock.calls.at(0)
    if (!savedCall) throw new Error('Expected the print format draft to be saved.')
    const saved = savedCall[0]
    expect(saved).toMatchObject({ for: { record: 'Service Request' }, paper: 'a4' })
    expect(saved.docx?.blocks?.[0]).toEqual({ type: 'heading', text: '{{ .doc.subject }}Service Request' })
    expect(saved.docx?.blocks?.[1]).toEqual({ type: 'title', text: '{{ .doc.subject }}' })
    expect(saved.docx?.blocks?.[2]).toEqual({ type: 'field', text: 'Record reference: {{ .doc.name }}' })
    expect(await screen.findByRole('link', { name: 'Open Configuration versions' })).toBeTruthy()
  })

  it('opens an existing versioned print format for editing', async () => {
    mocks.head.mockResolvedValue({ snapshot: { print_formats: [{ name: 'request_note', for: { record: 'Service Request' }, paper: 'a4', text: 'Request {{ .doc.subject }}', html: '<h1>{{ .doc.subject }}</h1>' }] } })
    renderPage()
    await screen.findByRole('tab', { name: 'Document structure' })
    fireEvent.click(await screen.findByRole('radio', { name: 'request_note' }))
    fireEvent.click(screen.getByRole('tab', { name: 'Text fallback' }))
    const textEditor = screen.getByRole('textbox', { name: 'Word text fallback' })
    expect(textEditor instanceof HTMLTextAreaElement ? textEditor.value : '').toBe('Request {{ .doc.subject }}')
  })
})
