import { useState } from 'react'
import { useNavigate } from '@tanstack/react-router'
import { useQueryClient } from '@tanstack/react-query'
import { toast } from '@/components/ui/toast'
import { UndakitApiError } from '@/lib/api/client'
import { copySavedReport, createSavedReport, deleteSavedReport, updateSavedReport, type ReportVisibility, type SavedReport } from '@/lib/api/explore'
import { searchFor, type Question } from './explore-model'
import { recordTitle, reportSearch, savedQuestionOf, suggestedName, type ReportDialogMode, type ReportDraft } from './explore-reports'
import type { ExploreRecordType } from '@/lib/api/explore'

export interface DialogState {
  mode: ReportDialogMode
  /** Changes on every open, so the dialog starts from its own defaults. */
  key: number
}

export interface ReportActionsInput {
  question: Question
  record: ExploreRecordType | undefined
  /** The saved report open in Explore, when the caller can see it. */
  report: SavedReport | undefined
  isAdmin: boolean
  today: string
}

const DELETED = 'Deleted. Nobody else loses anything.'

/** The Save, Rename, Delete and Save changes of a saved report: the dialog state and the Engine calls behind them. */
export function useReportActions({ question, record, report, isAdmin, today }: ReportActionsInput) {
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const [dialog, setDialog] = useState<DialogState | null>(null)
  const [busy, setBusy] = useState(false)
  const [takenName, setTakenName] = useState<string | null>(null)

  const close = () => { setDialog(null) }
  const reportsChanged = () => { void queryClient.invalidateQueries({ queryKey: ['explore', 'reports'] }) }
  const openIn = (search: Record<string, string>) => { void navigate({ to: '/workspace/insights/explore', search, replace: true }) }

  // Runs one Engine write: busy while it runs, and the name the Engine refused is kept for the dialog to show.
  const attempt = async (name: string | undefined, work: () => Promise<void>) => {
    setBusy(true)
    setTakenName(null)
    try {
      await work()
    } catch (failure) {
      if (failure instanceof UndakitApiError && failure.code === 'reports.name_taken' && name !== undefined) setTakenName(name)
      else toast.show({ message: failure instanceof Error ? failure.message : 'Couldn’t save the report. Try again.' })
    }
    setBusy(false)
  }

  const finishSave = (saved: SavedReport) => {
    openIn(reportSearch(saved, record, today))
    toast.show({ message: `Saved. It’s in the report picker for everyone who can see ${recordTitle(record)}.` })
    reportsChanged()
    close()
  }

  const submit = (draft: ReportDraft) => {
    if (!dialog || !record) return
    const mode = dialog.mode
    void attempt(draft.name, async () => {
      if (mode === 'delete') {
        if (!report) return
        await deleteSavedReport(report.id)
        close()
        openIn(searchFor(question))
        reportsChanged()
        toast.show({ message: DELETED })
      } else if (mode === 'rename' && report) {
        await updateSavedReport(report.id, { name: draft.name, visibility: report.visibility, question: report.question })
        close()
        reportsChanged()
        toast.show({ message: 'Saved.' })
      } else {
        finishSave(await writeNew({ mode, draft, report, question }))
      }
    })
  }

  // Save changes on your own report keeps its name and who can see it, and stores the question as it stands.
  const saveChanges = () => {
    if (!report) return
    void attempt(undefined, async () => {
      await updateSavedReport(report.id, { name: report.name, visibility: report.visibility, question: savedQuestionOf(question) })
      reportsChanged()
      toast.show({ message: 'Saved.' })
    })
  }

  const open = (mode: ReportDialogMode) => {
    setTakenName(null)
    setDialog({ mode, key: Date.now() })
  }

  return {
    dialog,
    busy,
    takenName,
    open,
    close,
    submit,
    saveChanges,
    /** The defaults the open dialog starts from: the suggested name for a new report, the report's own otherwise. */
    defaults: dialog && record ? dialogDefaults({ mode: dialog.mode, question, record, report, isAdmin }) : undefined,
  }
}

// A new report, or a copy of someone else's: the question as it stands, or the copy's name and who can see it.
function writeNew({ mode, draft, report, question }: { mode: ReportDialogMode; draft: ReportDraft; report: SavedReport | undefined; question: Question }): Promise<SavedReport> {
  if (mode === 'copy' && report) return copySavedReport(report.id, draft)
  return createSavedReport({ name: draft.name, visibility: draft.visibility, question: savedQuestionOf(question) })
}

function dialogDefaults({ mode, question, record, report, isAdmin }: { mode: ReportDialogMode; question: Question; record: ExploreRecordType; report: SavedReport | undefined; isAdmin: boolean }) {
  const shared: ReportVisibility = isAdmin ? 'shop' : 'private'
  if (mode === 'save' || !report) return { initialName: suggestedName(question, record), initialVisibility: shared }
  return { initialName: report.name, initialVisibility: mode === 'copy' ? shared : report.visibility }
}
