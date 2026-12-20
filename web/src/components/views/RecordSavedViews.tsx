import { useEffect, useRef, useState, type KeyboardEvent } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { SAVED_VIEW_NAME_LIMIT, savedViewNameError, type SavedRecordView } from './record-saved-views'

export type SavedViewDialogState =
  | { mode: 'save' }
  | { mode: 'rename'; id: string }

export interface SavedViewDialogProps {
  mode: 'save' | 'rename'
  /** The name the dialog starts with: the current name when renaming. */
  initialName: string
  views: readonly SavedRecordView[]
  editingId?: string
  /** A plain-language summary of what the view keeps, shown under the name as the design draws it. */
  summary: string
  onSave: (name: string) => void
  onDelete?: () => void
  onCancel: () => void
}

/**
 * The Save as view and Rename dialog. The name is unique per record type, at most 40 characters; the
 * error shows inline once the person tries to save. Enter saves, Escape cancels.
 */
export function SavedViewDialog({ mode, initialName, views, editingId, summary, onSave, onDelete, onCancel }: SavedViewDialogProps) {
  const [name, setName] = useState(initialName)
  const [tried, setTried] = useState(false)
  const inputRef = useRef<HTMLInputElement | null>(null)
  const error = tried ? savedViewNameError(name, views, editingId) : ''
  const errorId = 'saved-view-name-error'

  useEffect(() => {
    inputRef.current?.focus()
    inputRef.current?.select()
  }, [])

  const save = () => {
    if (savedViewNameError(name, views, editingId) !== '') {
      setTried(true)
      return
    }
    onSave(name.trim())
  }

  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'Enter') {
      event.preventDefault()
      save()
    } else if (event.key === 'Escape') {
      event.preventDefault()
      onCancel()
    }
  }

  return (
    <div role="dialog" aria-label={mode === 'rename' ? 'Rename view' : 'Save as a new view'} className="flex w-[340px] max-w-full flex-col gap-2.5 rounded-ws-card border border-ws-line bg-ws-paper p-3.5 shadow-lg">
      <strong className="text-sm">{mode === 'rename' ? 'Rename view' : 'Save as a new view'}</strong>
      <label className="flex flex-col gap-1.5">
        <span className="text-[13px] font-semibold text-ws-ink-2">Name</span>
        <Input
          ref={inputRef}
          value={name}
          maxLength={SAVED_VIEW_NAME_LIMIT + 1}
          onChange={(event) => setName(event.target.value)}
          onKeyDown={onKeyDown}
          aria-invalid={error !== ''}
          aria-describedby={error ? errorId : undefined}
        />
      </label>
      {error && <span id={errorId} role="alert" className="text-xs font-semibold text-ws-red">{error}</span>}
      <p className="m-0 text-[13px] text-ws-ink-3">{summary}</p>
      <div className="flex items-center justify-between gap-2">
        {mode === 'rename' && onDelete ? (
          <Button type="button" variant="secondary" className="border-ws-line-2 text-ws-red" onClick={onDelete}>Delete view</Button>
        ) : <span />}
        <div className="flex gap-2">
          <Button type="button" variant="secondary" onClick={onCancel}>Cancel</Button>
          <Button type="button" onClick={save}>Save</Button>
        </div>
      </div>
    </div>
  )
}

