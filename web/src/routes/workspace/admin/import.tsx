import { useMemo, useState } from 'react'
import { useMutation, useQuery } from '@tanstack/react-query'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card'
import { doctypesQueryKey, fetchDoctypes } from '@/lib/api/system'
import { describeImportError, duplicateKeyField, importFieldHint, missingRequiredFields, parseCsvHeader, runCsvImport, splitImportTargets, suggestMapping, type ImportMapping } from '@/lib/api/csv-import'
import { readLocalValue } from '@/lib/browser-storage'
import { ChoiceCards } from '@/components/ui/choice-cards'
import { ImportDropZone } from '@/components/import/ImportDropZone'
import { ImportRowCheck, type DuplicateRule } from '@/components/import/ImportRowCheck'
import { ImportDone, ImportRunning } from '@/components/import/ImportOutcome'
import { CsvColumnMapper } from '@/components/import/CsvColumnMapper'
import { ImportReportView } from '@/components/import/ImportReportView'
import { Stepper } from '@/components/ui/stepper'
import { formatFileSize } from '@/lib/upload-rules'

const IMPORT_STEPS = ['Choose a file', 'Match columns', 'Check rows', 'Import'] as const

const mappingKey = (doctype: string) => `undakit.import.mapping.${doctype}`

export default function AdminImportPage() {
  const [doctype, setDoctype] = useState('')
  const [file, setFile] = useState<File | null>(null)
  const [header, setHeader] = useState<string[]>([])
  // One id per file: a retried Import reuses it, so the Engine skips rows it already wrote.
  const [importId, setImportId] = useState(() => crypto.randomUUID())
  const [duplicate, setDuplicate] = useState<DuplicateRule>('update')
  const [triedCheck, setTriedCheck] = useState(false)
  const { data: doctypes = [] } = useQuery({ queryKey: doctypesQueryKey(), queryFn: fetchDoctypes, staleTime: 5 * 60_000 })
  const { importable, operationOnly } = useMemo(() => splitImportTargets(doctypes), [doctypes])
  const target = importable.find((d) => d.name === doctype)

  // Saved mapping wins; otherwise suggest from header/field names. Manual edits override both.
  const [edited, setEdited] = useState<ImportMapping | null>(null)
  const mapping = useMemo<ImportMapping>(() => {
    if (edited) return edited
    if (!target || header.length === 0) return {}
    let saved: ImportMapping = {}
    try { saved = JSON.parse(readLocalValue(mappingKey(target.name)) ?? '{}') } catch { /* ignore */ }
    const valid = Object.fromEntries(Object.entries(saved).filter(([c, f]) => header.includes(c) && target.fields.some((x) => x.fieldname === f)))
    return Object.keys(valid).length ? valid : suggestMapping(header, target.fields)
  }, [edited, target, header])

  const keyField = target ? duplicateKeyField(target.fields, mapping) : undefined
  // Without a unique mapped field there is nothing to match a duplicate on, so the rule falls back to add.
  const rule: DuplicateRule = keyField ? duplicate : 'add'
  const keysFor = (r: DuplicateRule) => (r === 'update' && keyField ? [keyField.fieldname] : [])
  const missing = target ? missingRequiredFields(target.fields, mapping) : []

  const preview = useMutation({
    mutationFn: (keys: string[]) => runCsvImport({ doctype, file: file as File, mapping, importId, dryRun: true, keyFields: keys }),
  })
  const apply = useMutation({
    mutationFn: (keys: string[]) => runCsvImport({ doctype, file: file as File, mapping, importId, dryRun: false, keyFields: keys }),
  })
  const reset = () => { preview.reset(); apply.reset(); setTriedCheck(false) }

  const onFile = async (f: File) => {
    setFile(f)
    setEdited(null)
    setImportId(crypto.randomUUID())
    reset()
    setHeader(parseCsvHeader(await f.text()))
  }
  const save = () => { try { window.localStorage.setItem(mappingKey(doctype), JSON.stringify(mapping)) } catch { /* storage unavailable */ } }
  const ready = !!target && !!file && Object.keys(mapping).length > 0
  const check = () => {
    setTriedCheck(true)
    if (missing.length === 0) preview.mutate(keysFor(rule))
  }
  const changeDuplicate = (next: DuplicateRule) => {
    setDuplicate(next)
    if (preview.data) preview.mutate(keysFor(next))
  }
  // The flow's place: a file and a target are chosen, rows are checked once a preview exists, done once applied.
  const currentStep = apply.isPending || apply.data ? 3 : preview.data ? 2 : target && header.length > 0 ? 1 : 0
  const startAgain = () => {
    setFile(null)
    setHeader([])
    setEdited(null)
    setImportId(crypto.randomUUID())
    reset()
  }

  return (
    <div className="mx-auto max-w-2xl space-y-4 p-4">
      <Card>
        <CardHeader>
          <CardTitle>Import CSV</CardTitle>
          <CardDescription>Pick what you are importing, choose a CSV file, then match its columns to fields.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <Stepper label="Import steps" steps={IMPORT_STEPS} current={currentStep} />
          <ChoiceCards
            label="What are you importing?"
            options={importable.map((d) => ({ value: d.name, title: d.name, description: importFieldHint(d) }))}
            value={doctype || null}
            onChange={(value) => { setDoctype(value); setEdited(null); reset() }}
          />
          {operationOnly.length > 0 && (
            <p className="text-sm text-muted-foreground">
              {operationOnly.slice(0, 5).map((d) => d.name).join(', ')}{operationOnly.length > 5 ? ` and ${operationOnly.length - 5} more` : ''} {operationOnly.length === 1 ? 'is' : 'are'} changed through operations, so {operationOnly.length === 1 ? 'it' : 'they'} cannot be imported as records.
            </p>
          )}
          <ImportDropZone onFile={(f) => void onFile(f)} />
          {file && <p className="m-0 text-sm text-ws-ink-3">{file.name}, {formatFileSize(file.size)}</p>}
          {target && header.length > 0 && !preview.data && (
            <>
              <CsvColumnMapper header={header} fields={target.fields} mapping={mapping} onChange={(m) => { setEdited(m); reset() }} />
              {triedCheck && missing.length > 0 && (
                <p role="alert" className="m-0 text-sm text-ws-red-ink">
                  Match a column to {missing.map((f) => f.label || f.fieldname).join(' and ')}. Every {target.name} record needs it.
                </p>
              )}
              <div className="flex gap-2">
                <Button variant="outline" disabled={!ready} onClick={save}>Save mapping</Button>
                <Button disabled={!ready || preview.isPending} onClick={check}>Check the rows</Button>
              </div>
            </>
          )}
          {preview.isError && <p role="alert" className="text-sm text-destructive">{describeImportError(preview.error, doctype)}</p>}
          {preview.data && apply.isPending && <ImportRunning rows={preview.data.succeeded} />}
          {preview.data && !apply.data && !apply.isPending && target && (
            <ImportRowCheck
              report={preview.data}
              mapping={mapping}
              keyField={keyField}
              duplicate={rule}
              onDuplicateChange={changeDuplicate}
              onBack={reset}
              onImport={() => apply.mutate(keysFor(rule))}
              busy={apply.isPending || preview.isPending}
            />
          )}
          {apply.isError && <p role="alert" className="text-sm text-destructive">{describeImportError(apply.error, doctype)}</p>}
          {apply.data && <ImportDone report={apply.data} onAgain={startAgain} />}
          {apply.data && <ImportReportView report={apply.data} mapping={mapping} />}
        </CardContent>
      </Card>
    </div>
  )
}
