import { useRef, useState, type RefObject } from 'react'
import { Button } from '@/components/ui/button'
import { CardDescription } from '@/components/ui/card'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { RadioGroup } from '@/components/ui/radio-group'
import { Stack } from '@/components/ui/stack'
import type { ReportVisibility } from '@/lib/api/explore'
import type { ReportDialogMode, ReportDraft } from './explore-reports'

export interface ReportDialogProps {
  mode: ReportDialogMode
  /** The name the dialog starts with: the suggested name for a new report, the report's own otherwise. */
  initialName: string
  /** The visibility the dialog starts with: the report's own for rename and delete, else shop when the caller may share. */
  initialVisibility: ReportVisibility
  /** "Expenses": the record type the share choice and the delete text name. */
  recordTitle: string
  /** Only the administrator may share a report with the whole shop; everyone else saves "Only me". */
  canShare: boolean
  /** The name the Engine refused because another report has it. */
  takenName: string | null
  busy: boolean
  onClose: () => void
  onSubmit: (draft: ReportDraft) => void
}

const TITLES: Record<ReportDialogMode, string> = { save: 'Save this report', copy: 'Save this report', rename: 'Rename report', delete: 'Delete report' }
const ACTIONS: Record<ReportDialogMode, string> = { save: 'Save report', copy: 'Save report', rename: 'Rename', delete: 'Delete report' }
const ONLY_ME = { value: 'private', label: 'Only me', hint: 'Kept in your own picker' }

/** The save, copy, rename and delete dialog of a saved report: centred, a bottom sheet on phone. */
export function ReportDialog({ mode, initialName, initialVisibility, recordTitle, canShare, takenName, busy, onClose, onSubmit }: Readonly<ReportDialogProps>) {
  const [name, setName] = useState(initialName)
  const [visibility, setVisibility] = useState<ReportVisibility>(initialVisibility)
  const [tried, setTried] = useState(false)
  const nameRef = useRef<HTMLInputElement>(null)
  const trimmed = name.trim()
  const nameError = nameErrorOf(tried && trimmed === '', takenName === trimmed ? trimmed : null)
  const title = mode === 'delete' ? `Delete “${initialName}”?` : TITLES[mode]

  const submit = () => {
    if (busy) return
    if (mode !== 'delete' && trimmed === '') {
      setTried(true)
      return
    }
    onSubmit({ name: trimmed, visibility })
  }

  return (
    <Dialog open onOpenChange={(open) => { if (!open) onClose() }}>
      <DialogContent initialFocus={nameRef} showCloseButton={false} className="max-w-[calc(100%-2rem)] gap-4 p-5 sm:max-w-[440px] max-tablet:top-auto max-tablet:right-0 max-tablet:bottom-0 max-tablet:left-0 max-tablet:w-full max-tablet:max-w-none max-tablet:translate-x-0 max-tablet:translate-y-0 max-tablet:rounded-t-[20px] max-tablet:rounded-b-none">
        <DialogTitle className="text-lg font-bold">{title}</DialogTitle>
        {mode === 'delete' ? (
          <DialogDescription className="text-sm text-ws-ink-2">{deleteText(initialVisibility, recordTitle)}</DialogDescription>
        ) : (
          <Stack className="gap-4">
            <NameField fieldRef={nameRef} name={name} error={nameError} onChange={setName} onEnter={submit} />
            {mode !== 'rename' && <ShareChoice canShare={canShare} recordTitle={recordTitle} value={visibility} onChange={setVisibility} />}
          </Stack>
        )}
        <DialogFooter className="m-0 flex-col-reverse gap-2 border-0 bg-transparent p-0 tablet:flex-row tablet:justify-end">
          <Button type="button" variant="secondary" className="h-12 min-h-12 w-full tablet:h-9 tablet:min-h-9 tablet:w-auto" onClick={onClose}>Cancel</Button>
          <Button type="button" variant={mode === 'delete' ? 'danger' : 'primary'} className="h-12 min-h-12 w-full tablet:h-9 tablet:min-h-9 tablet:w-auto" disabled={busy} busy={busy} onClick={submit}>{ACTIONS[mode]}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

function nameErrorOf(empty: boolean, taken: string | null): string {
  if (empty) return 'Give the report a name.'
  return taken === null ? '' : `There’s already a report called “${taken}”. Pick another name.`
}

function deleteText(visibility: ReportVisibility, recordTitle: string): string {
  if (visibility === 'private') return 'Only you can see this report, so nobody else loses it. This can’t be undone.'
  return `Everyone who can see ${recordTitle} loses it. This can’t be undone.`
}

function NameField({ fieldRef, name, error, onChange, onEnter }: Readonly<{ fieldRef: RefObject<HTMLInputElement | null>; name: string; error: string; onChange: (value: string) => void; onEnter: () => void }>) {
  return (
    <Stack className="gap-1.5">
      <Label htmlFor="report-name" className="text-[13px] font-semibold text-ws-ink-2">Name</Label>
      <Input ref={fieldRef} id="report-name" value={name} onChange={(event) => { onChange(event.target.value) }} onKeyDown={(event) => { if (event.key === 'Enter') { event.preventDefault(); onEnter() } }} aria-invalid={error !== '' || undefined} aria-describedby="report-name-hint" />
      <CardDescription id="report-name-hint" role={error ? 'alert' : undefined} className={error ? 'text-xs font-semibold text-ws-red' : 'text-xs text-ws-ink-3'}>{error || 'Shown in the report picker.'}</CardDescription>
    </Stack>
  )
}

function ShareChoice({ canShare, recordTitle, value, onChange }: Readonly<{ canShare: boolean; recordTitle: string; value: ReportVisibility; onChange: (value: ReportVisibility) => void }>) {
  const options = canShare
    ? [{ value: 'shop', label: `Everyone who can see ${recordTitle}`, hint: `Shows in the report picker for everyone who can see ${recordTitle}` }, ONLY_ME]
    : [ONLY_ME]
  return <RadioGroup legend="Who can see it" name="report-visibility" value={value} onValueChange={(next) => { onChange(next === 'shop' ? 'shop' : 'private') }} options={options} />
}
