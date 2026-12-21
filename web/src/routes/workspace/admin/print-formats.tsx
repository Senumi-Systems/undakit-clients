import { useMemo, useState } from 'react'
import { Link } from '@tanstack/react-router'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { PageHeader } from '@/components/layout/PageFrame'
import { Alert } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { DocxTemplateEditor, type DocxBlock } from '@/components/ui/docx-template-editor'
import { Input } from '@/components/ui/input'
import { Field, FieldDescription, Label } from '@/components/ui/primitives'
import { RadioGroup } from '@/components/ui/radio-group'
import { SandboxedPreview } from '@/components/ui/sandboxed-preview'
import { SelectField } from '@/components/ui/select-field'
import { Skeleton } from '@/components/ui/skeleton'
import { Stack, Grid, Cluster } from '@/components/ui/stack'
import { Textarea } from '@/components/ui/textarea'
import { fetchConfigHeadSnapshot, fetchDoctypes } from '@/lib/api/system'
import { savePrintFormatDraft, type PrintFormatDraft } from '@/lib/api/print'
import type { DocType } from '@/types/undakit'

type PaperSize = PrintFormatDraft['paper']
const PAPER_OPTIONS: { value: PaperSize; label: string }[] = [
  { value: 'a4', label: 'A4 document' },
  { value: 'thermal_80', label: '80 mm receipt' },
  { value: 'thermal_58', label: '58 mm receipt' },
]
type EditorTab = 'docx' | 'text' | 'html'

function asFormats(snapshot: Record<string, unknown> | undefined): PrintFormatDraft[] {
  const value = snapshot?.print_formats
  return Array.isArray(value) ? value.filter(isPrintFormat) : []
}

function isPrintFormat(value: unknown): value is PrintFormatDraft {
  if (typeof value !== 'object' || value === null) return false
  const item = value as Record<string, unknown>
  const target = item.for
  return typeof item.name === 'string' && typeof target === 'object' && target !== null
    && typeof (target as Record<string, unknown>).record === 'string'
    && isPaperSize(item.paper) && typeof item.text === 'string'
}

function isPaperSize(value: unknown): value is PaperSize {
  return PAPER_OPTIONS.some((option) => option.value === value)
}

function newFormat(doctype: DocType): PrintFormatDraft {
  const rawSlug = doctype.name.toLowerCase().replace(/[^a-z\d]+/g, '_')
  let start = 0
  let end = rawSlug.length
  while (start < end && rawSlug[start] === '_') start += 1
  while (end > start && rawSlug[end - 1] === '_') end -= 1
  const slug = rawSlug.slice(start, end)
  const printableFields = doctype.fields.filter((field) => !field.hidden && field.fieldname !== doctype.title_field && field.fieldtype !== 'Table' && field.fieldtype !== 'Password' && !['Section Break', 'Column Break', 'Heading'].includes(field.fieldtype))
  const blocks: DocxBlock[] = [
    { type: 'heading', text: doctype.name },
    { type: 'title', text: `{{ .doc.${doctype.title_field || 'name'} }}` },
    { type: 'field', text: 'Record reference: {{ .doc.name }}' },
    { type: 'divider', text: '' },
    { type: 'heading', text: 'Record information' },
    ...printableFields.map((field) => ({ type: 'field' as const, text: `${field.label || field.fieldname}: {{ .doc.${field.fieldname} }}` })),
  ]
  const htmlRows = printableFields.map((field) => `<div class="record-row" style="display:grid;grid-template-columns:38% minmax(0,1fr);gap:22px;padding:13px 0;border-bottom:1px solid #e3e8ed"><dt style="color:#536575;font-size:10px;font-weight:700;letter-spacing:.5px;text-transform:uppercase">${htmlEscape(field.label || field.fieldname)}</dt><dd style="margin:0;color:#1f3246;line-height:1.5;overflow-wrap:anywhere">{{ .doc.${field.fieldname} }}</dd></div>`).join('\n')
  const textRows = printableFields.map((field) => `${field.label || field.fieldname}: {{ .doc.${field.fieldname} }}`).join('\n')
  const html = `<style>@page{size:A4 portrait;margin:0}@media(max-width:460px){.record-document{padding:30px 28px!important}.record-title{font-size:24px!important}.record-row{display:block!important;padding:10px 0!important}.record-row dt{margin-bottom:4px!important}}</style>
<main class="record-document" style="box-sizing:border-box;max-width:760px;margin:0 auto;padding:56px 64px;color:#273746;font-family:Arial,Helvetica,sans-serif;background:#fff">
  <header style="border-top:5px solid #315b78;padding-top:24px;margin-bottom:42px">
    <p style="margin:0 0 10px;color:#426b87;font-size:10px;font-weight:700;letter-spacing:1.8px;text-transform:uppercase">${htmlEscape(doctype.name)}</p>
    <h1 class="record-title" style="margin:0 0 12px;color:#1f3246;font-family:Georgia,'Times New Roman',serif;font-size:30px;font-weight:600">{{ .doc.${doctype.title_field || 'name'} }}</h1>
    <p style="margin:0;color:#657584;font-size:12px">${htmlEscape(doctype.name)} &nbsp; · &nbsp; Reference {{ .doc.name }}</p>
  </header>
  <section aria-labelledby="record-information"><h2 id="record-information" style="margin:0 0 14px;color:#315b78;font-size:12px;letter-spacing:1.2px;text-transform:uppercase">Record information</h2><dl class="record-fields" style="margin:0">${htmlRows}</dl></section>
  <footer style="margin-top:48px;padding-top:13px;border-top:1px solid #cbd5dd;color:#758391;font-size:10px">Prepared from the current authorized record.</footer>
</main>`
  return {
    name: `${slug || 'record'}_document`,
    for: { record: doctype.name },
    paper: 'a4',
    text: `${doctype.name.toUpperCase()}\n{{ .doc.${doctype.title_field || 'name'} }}\nRecord reference: {{ .doc.name }}\n\nRECORD INFORMATION\n${textRows}`,
    html,
    docx: { blocks },
  }
}

function htmlEscape(value: string): string {
  return value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;')
}

function sampleValue(template: string, doctype?: DocType): string {
  const values = new Map((doctype?.fields ?? []).map((field) => [field.fieldname, field.label || field.fieldname]))
  values.set('name', `Sample ${doctype?.name ?? 'record'}`)
  if (doctype?.title_field) values.set(doctype.title_field, `Sample ${doctype.name}`)
  return template.replace(/{{\s*\.doc\.(\w+)\s*}}/g, (_match, field: string) => values.get(field) ?? `[${field}]`)
}

function previewHtml(tab: EditorTab, format: PrintFormatDraft, doctype: DocType | undefined, blocks: DocxBlock[]): string {
  if (tab === 'docx') return `<style>@media(max-width:460px){.record-document{padding:30px 28px!important}.record-title{font-size:24px!important}.record-row{display:block!important;padding:10px 0!important}.record-row dt{margin-bottom:4px!important}}</style><main class="record-document" style="box-sizing:border-box;min-height:100%;padding:38px 34px;color:#273746;font:14px Arial,Helvetica,sans-serif;background:#fff;border-top:5px solid #315b78">${blocks.map((block) => {
    const text = htmlEscape(sampleValue(block.text, doctype)).replace(/\n/g, '<br>')
    if (block.type === 'divider') return '<hr style="margin:22px 0;border:0;border-top:1px solid #cbd5dd">'
    if (block.type === 'title') return `<h1 class="record-title" style="margin:0 0 22px;color:#1f3246;font:600 30px Georgia,'Times New Roman',serif">${text}</h1>`
    if (block.type === 'heading') return `<h2 style="margin:26px 0 10px;color:#315b78;font-size:12px;letter-spacing:1.2px;text-transform:uppercase">${text}</h2>`
    if (block.type === 'field') {
      const separator = text.indexOf(':')
      const label = separator >= 0 ? text.slice(0, separator + 1) : text
      const value = separator >= 0 ? text.slice(separator + 1).trim() : ''
      return `<dl class="record-row" style="display:grid;grid-template-columns:38% minmax(0,1fr);gap:12px;margin:0;padding:11px 0;border-bottom:1px solid #e3e8ed;line-height:1.5"><dt style="color:#536575;font-size:9px;font-weight:700;letter-spacing:.4px;text-transform:uppercase">${label}</dt><dd style="margin:0;color:#1f3246;overflow-wrap:anywhere">${value}</dd></dl>`
    }
    if (block.type === 'quote') return `<blockquote style="margin:12px 0;padding-left:16px;border-left:3px solid #9aafbf;color:#536575">${text}</blockquote>`
    return `<p style="margin:0;padding:10px 0;border-bottom:1px solid #e3e8ed;line-height:1.55">${text}</p>`
  }).join('')}<footer style="margin-top:38px;padding-top:12px;border-top:1px solid #cbd5dd;color:#758391;font-size:10px">Prepared from the current authorized record.</footer></main>`
  if (tab === 'html' && format.html) {
    return format.html.replace(/{{\s*\.doc\.(\w+)\s*}}/g, (_match, field: string) => htmlEscape(sampleValue(`{{ .doc.${field} }}`, doctype)))
  }
  return `<pre>${htmlEscape(sampleValue(format.text, doctype))}</pre>`
}

function recordOptions(doctypes: DocType[]) {
  return doctypes.map((doctype) => ({ value: doctype.name, label: doctype.name }))
}

function paperFrom(value: string, previous: PaperSize): PaperSize {
  return isPaperSize(value) ? value : previous
}

function TemplateBody({ tab, active, blocks, selectedDoc, onTabChange, onBlocksChange, onTextChange }: Readonly<{
  tab: EditorTab
  active: PrintFormatDraft
  blocks: DocxBlock[]
  selectedDoc: DocType | undefined
  onTabChange: (tab: EditorTab) => void
  onBlocksChange: (blocks: DocxBlock[]) => void
  onTextChange: (value: string) => void
}>) {
  const content = tab === 'text' ? active.text : (active.html ?? '')
  const label = tab === 'text' ? 'Word text fallback' : 'HTML document template'
  return (
    <Stack className="gap-2">
      <Cluster className="justify-between">
        <Cluster role="tablist" aria-label="Template format" className="rounded-lg bg-muted p-1">
          <Button role="tab" aria-selected={tab === 'docx'} type="button" variant={tab === 'docx' ? 'secondary' : 'ghost'} size="sm" onClick={() => { onTabChange('docx') }}>Document structure</Button>
          <Button role="tab" aria-selected={tab === 'html'} type="button" variant={tab === 'html' ? 'secondary' : 'ghost'} size="sm" onClick={() => { onTabChange('html') }}>HTML layout</Button>
          <Button role="tab" aria-selected={tab === 'text'} type="button" variant={tab === 'text' ? 'secondary' : 'ghost'} size="sm" onClick={() => { onTabChange('text') }}>Text fallback</Button>
        </Cluster>
        <FieldDescription>Record fields use labels from the selected DocType.</FieldDescription>
      </Cluster>
      {tab === 'docx'
        ? <DocxTemplateEditor key={active.name} blocks={blocks} fields={(selectedDoc?.fields ?? []).filter((field) => !field.hidden && field.fieldtype !== 'Table')} onChange={onBlocksChange} />
        : <Textarea aria-label={label} value={content} onChange={(event) => { onTextChange(event.target.value) }} className="min-h-64 font-mono text-sm" spellCheck={false} />}
      <FieldDescription>Word layout blocks control hierarchy in both PDF and Word downloads. HTML layout is used by browser preview and print. Text fallback supports older templates.</FieldDescription>
    </Stack>
  )
}

function TemplateFields({ active, startOptions, docOptions, onChoose, onNameChange, onDocChange, onPaperChange }: Readonly<{
  active: PrintFormatDraft
  startOptions: { value: string; label: string }[]
  docOptions: { value: string; label: string }[]
  onChoose: (name: string) => void
  onNameChange: (name: string) => void
  onDocChange: (name: string) => void
  onPaperChange: (paper: PaperSize) => void
}>) {
  const startValue = startOptions.some((item) => item.value === active.name) ? active.name : '__new'
  return (
    <Grid className="gap-4 sm:grid-cols-2">
      <Field>
        {startOptions.length <= 5
          ? <RadioGroup legend="Start from" name="print-template-existing" options={startOptions} value={startValue} onValueChange={(value) => { onChoose(value === '__new' ? '' : value) }} />
          : <><Label htmlFor="print-template-existing">Start from</Label><SelectField id="print-template-existing" value={startValue} onChange={(event) => { onChoose(event.target.value === '__new' ? '' : event.target.value) }} options={startOptions} /></>}
      </Field>
      <Field><Label htmlFor="print-template-name">Template name</Label><Input id="print-template-name" value={active.name} onChange={(event) => { onNameChange(event.target.value) }} /></Field>
      <Field>
        {docOptions.length <= 5
          ? <RadioGroup legend="For records of type" name="print-template-doctype" options={docOptions} value={active.for.record} onValueChange={onDocChange} />
          : <><Label htmlFor="print-template-doctype">For records of type</Label><SelectField id="print-template-doctype" value={active.for.record} onChange={(event) => { onDocChange(event.target.value) }} options={docOptions} /> </>}
      </Field>
      <RadioGroup legend="Paper size" name="print-template-paper" options={PAPER_OPTIONS} value={active.paper} onValueChange={(value) => { onPaperChange(paperFrom(value, active.paper)) }} />
    </Grid>
  )
}

export default function AdminPrintFormatsPage() {
  const doctypes = useQuery({ queryKey: ['doctypes'], queryFn: fetchDoctypes, staleTime: 60_000 })
  const head = useQuery({ queryKey: ['admin', 'config-head-snapshot'], queryFn: fetchConfigHeadSnapshot, staleTime: 15_000 })
  const formats = useMemo(() => asFormats(head.data?.snapshot), [head.data])
  if (doctypes.isPending || head.isPending) return <Stack className="undakit-page-frame undakit-page-frame--wide gap-4"><Skeleton className="h-14 w-72" /><Skeleton className="h-72 w-full" /></Stack>
  if (doctypes.isError || head.isError) return <Alert tone="danger" summary="Could not load templates and record types." className="undakit-page-frame undakit-page-frame--wide" next="Reload this page to try again." />
  if (doctypes.data.length === 0) return <Stack className="undakit-page-frame undakit-page-frame--wide"><PageHeader eyebrow="Administrator" title="Document templates" description="Create printable documents and Word files from your records." /><FieldDescription>Create a table first, then return to design its document.</FieldDescription></Stack>
  return <TemplateWorkspace doctypes={doctypes.data} formats={formats} />
}

function TemplateWorkspace({ doctypes, formats }: Readonly<{ doctypes: DocType[]; formats: PrintFormatDraft[] }>) {
  const queryClient = useQueryClient()
  const [format, setFormat] = useState<PrintFormatDraft | null>(null)
  const [isNewTemplate, setIsNewTemplate] = useState(true)
  const [tab, setTab] = useState<EditorTab>('docx')
  const [message, setMessage] = useState('')
  const save = useMutation({
    mutationFn: savePrintFormatDraft,
    onSuccess: (result) => {
      setIsNewTemplate(false)
      setMessage(`Saved as configuration draft v${String(result.version_num)}. Review and activate it in Configuration versions before staff can use it.`)
      void queryClient.invalidateQueries({ queryKey: ['admin', 'versions'] })
      void queryClient.invalidateQueries({ queryKey: ['admin', 'config-head-snapshot'] })
    },
    onError: (error) => { setMessage(error instanceof Error ? error.message : 'Could not save this template.') },
  })
  const choose = (name: string) => {
    const existing = formats.find((item) => item.name === name)
    if (existing) {
      setFormat({ ...existing, for: { ...existing.for } })
      setIsNewTemplate(false)
    } else {
      setFormat(newFormat(doctypes[0]))
      setIsNewTemplate(true)
    }
    setMessage('')
  }
  const active = format ?? newFormat(doctypes[0])
  const selectedDoc = doctypes.find((doctype) => doctype.name === active.for.record)
  const blocks = active.docx?.blocks ?? []
  const preview = previewHtml(tab, active, selectedDoc, blocks)
  const updateBlocks = (next: DocxBlock[]) => { setFormat({ ...active, docx: next.length > 0 ? { blocks: next } : undefined }) }
  const updateTemplate = (value: string) => {
    setFormat(tab === 'text' ? { ...active, text: value } : { ...active, html: value })
  }
  const changeDocType = (name: string) => {
    const selected = doctypes.find((doctype) => doctype.name === name)
    if (!selected) return
    setFormat(isNewTemplate ? newFormat(selected) : { ...active, for: { record: name } })
    setMessage('')
  }
  const startOptions = [{ value: '__new', label: 'New template' }, ...formats.map((item) => ({ value: item.name, label: item.name }))]
  const docOptions = recordOptions(doctypes)

  return (
    <Stack className="undakit-page-frame undakit-page-frame--wide gap-5">
      <PageHeader eyebrow="Administrator" title="Document templates" description="Design formal PDFs and Word documents from your records." actions={<Button type="button" variant="outline" onClick={() => { choose('') }}>New template</Button>} />
      <Grid className="gap-5 xl:grid-cols-[minmax(0,1fr)_minmax(320px,0.8fr)]">
        <Card>
          <CardHeader><CardTitle>Template setup</CardTitle><CardDescription>Templates are saved into the same versioned Engine configuration as your tables and workflows.</CardDescription></CardHeader>
          <CardContent>
            <Stack className="gap-4">
              <TemplateFields active={active} startOptions={startOptions} docOptions={docOptions} onChoose={choose} onNameChange={(name) => { setFormat({ ...active, name }) }} onDocChange={changeDocType} onPaperChange={(paper) => { setFormat({ ...active, paper }) }} />
              {isNewTemplate && <FieldDescription>Changing the record type rebuilds the starter fields for that type.</FieldDescription>}
              <TemplateBody tab={tab} active={active} blocks={blocks} selectedDoc={selectedDoc} onTabChange={setTab} onBlocksChange={updateBlocks} onTextChange={updateTemplate} />
              <Cluster className="justify-between border-t pt-4">
                <FieldDescription>Saving creates a draft. Review and activate it in Configuration versions before it becomes live.</FieldDescription>
                <Button type="button" disabled={save.isPending || !active.name.trim() || (!active.text.trim() && !active.docx?.blocks.length)} onClick={() => { setMessage(''); save.mutate(active) }}>{save.isPending ? 'Saving…' : 'Save draft'}</Button>
              </Cluster>
              {message && <Alert tone={save.isError ? 'danger' : 'success'} summary={message} action={save.isSuccess ? <Link className="font-medium underline" to="/workspace/admin/versions">Open Configuration versions</Link> : undefined} />}
            </Stack>
          </CardContent>
        </Card>
        <Card>
          <CardHeader><CardTitle>Sample preview</CardTitle><CardDescription>Uses sample field labels only. The Engine supplies real record data after authorization.</CardDescription></CardHeader>
          <CardContent><Stack className="gap-3"><SandboxedPreview title="Sample document preview" html={preview} className="h-[520px] w-full rounded-lg border bg-white" /><FieldDescription>This preview does not fetch a real record. Print and Word downloads use the Engine’s authorized print API after activation.</FieldDescription></Stack></CardContent>
        </Card>
      </Grid>
    </Stack>
  )
}
