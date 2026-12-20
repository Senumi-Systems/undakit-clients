import { useId, useRef, useState, type DragEvent } from 'react'
import { FileText, Paperclip, Upload as UploadIcon } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Progress } from '@/components/ui/progress'
import { uploadFileWithProgress, type UploadedFile } from '@/lib/api/files'
import { shrinkImageForUpload } from '@/lib/image-shrink'
import { useConnectionStatus } from '@/lib/connection-state'
import { refuseUpload, formatFileSize, type UploadRules } from '@/lib/upload-rules'
import { cn } from '@/lib/utils'

type ItemStatus = 'queued' | 'uploading' | 'done' | 'failed' | 'rejected' | 'waiting'

interface UploadItem {
  id: number
  name: string
  size: number
  status: ItemStatus
  progress: number
  error?: string
  file?: File
}

export interface UploadProps {
  /** Zone title, e.g. "Add delivery notes or receipts". */
  zoneTitle: string
  /** Field type sent with the upload, used by the Engine for storage rules. */
  fieldtype: string
  /** Extension rules: they give the accept list, the hint and the refusal. Omit when `accept`, `hint` and `check` are given. */
  rules?: UploadRules
  /** Comma list for the picker and the Engine (e.g. ".pdf,image/*"); overrides the accept list from `rules`. */
  accept?: string
  /** Replaces the extension, size and count check: returns the refusal text, or null to upload. `attached` counts files already accepted. */
  check?: (file: File, attached: number) => string | null
  /** Replaces the hint built from `rules`. */
  hint?: string
  /** Id for the file input, so an outer label can point at it. */
  inputId?: string
  multiple?: boolean
  /** Photos are resized on the device before upload. */
  shrinkPhotos?: boolean
  onUploaded?: (file: UploadedFile) => void
}

const MAX_MB = (bytes: number) => `${Math.round(bytes / (1024 * 1024))} MB`

// Choose files is a real file input; drop is an extra. Limits are stated before anything fails.
// Files picked offline wait in the list and go on Retry once the connection is back.
export function Upload({ zoneTitle, fieldtype, rules, accept: acceptOverride, check, hint: hintOverride, inputId: inputIdProp, multiple = true, shrinkPhotos = false, onUploaded }: UploadProps) {
  const generatedInputId = useId()
  const inputId = inputIdProp ?? generatedInputId
  const hintId = useId()
  const [items, setItems] = useState<UploadItem[]>([])
  const [dragging, setDragging] = useState(false)
  const nextId = useRef(1)
  const controllers = useRef(new Map<number, AbortController>())
  const online = useConnectionStatus() !== 'offline'
  const accept = acceptOverride ?? rules?.extensions.map((extension) => `.${extension}`).join(',')
  const hint = hintOverride ?? (rules ? `${rules.formatsLabel}. Up to ${MAX_MB(rules.maxBytes)} each, ${rules.maxFiles} files per field.` : '')

  const update = (id: number, change: Partial<UploadItem>) => setItems((list) => list.map((item) => (item.id === id ? { ...item, ...change } : item)))

  const run = async (item: UploadItem, file: File) => {
    const controller = new AbortController()
    controllers.current.set(item.id, controller)
    update(item.id, { status: 'uploading', progress: 0, error: undefined })
    try {
      const sendable = shrinkPhotos ? await shrinkImageForUpload(file) : file
      const uploaded = await uploadFileWithProgress(sendable, fieldtype, (fraction) => update(item.id, { progress: fraction }), controller.signal, accept)
      update(item.id, { status: 'done', progress: 1 })
      onUploaded?.(uploaded)
    } catch (error) {
      if (controller.signal.aborted) {
        setItems((list) => list.filter((entry) => entry.id !== item.id))
      } else {
        update(item.id, { status: 'failed', error: error instanceof Error ? error.message : 'Upload failed' })
      }
    } finally {
      controllers.current.delete(item.id)
    }
  }

  const addFiles = (picked: FileList | File[]) => {
    const files = Array.from(picked)
    let attached = items.filter((item) => item.status !== 'rejected' && item.status !== 'failed').length
    const created: UploadItem[] = []
    for (const file of files) {
      const id = nextId.current++
      const reason = check ? check(file, attached) : rules ? refuseUpload(file, rules, attached) : null
      if (reason) {
        created.push({ id, name: file.name, size: file.size, status: 'rejected', progress: 0, error: reason })
        continue
      }
      attached++
      created.push({ id, name: file.name, size: file.size, status: online ? 'queued' : 'waiting', progress: 0, file })
    }
    setItems((list) => [...list, ...created])
    for (const item of created) {
      if (item.file && online) void run(item, item.file)
    }
  }

  const onDrop = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault()
    setDragging(false)
    if (event.dataTransfer.files.length > 0) addFiles(event.dataTransfer.files)
  }

  const retry = (item: UploadItem) => {
    if (item.file) void run(item, item.file)
  }

  const cancel = (item: UploadItem) => {
    const controller = controllers.current.get(item.id)
    if (controller) controller.abort()
    else setItems((list) => list.filter((entry) => entry.id !== item.id))
  }

  const attachedCount = items.filter((item) => item.status === 'done').length
  const countable = items.filter((item) => item.status !== 'rejected').length

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-col gap-1">
        <span className="text-sm font-semibold">{zoneTitle}</span>
        <span id={hintId} className="text-[13px] text-ws-ink-3">{hint}</span>
      </div>
      <div
        role="group"
        aria-label={zoneTitle}
        aria-describedby={hintId}
        onDragOver={(event) => { event.preventDefault(); setDragging(true) }}
        onDragLeave={() => setDragging(false)}
        onDrop={onDrop}
        className={cn(
          'flex flex-col items-center gap-2.5 rounded-ws-card border border-dashed px-4 py-7 text-center transition-[border-color,background-color] duration-150',
          dragging ? 'border-ws-accent bg-ws-sel' : 'border-ws-line-control',
        )}
      >
        <span className="text-ws-ink-3" aria-hidden="true"><UploadIcon className="size-6" /></span>
        <strong className="text-sm font-semibold">{dragging ? 'Drop to attach' : zoneTitle}</strong>
        <div className="flex flex-wrap items-center justify-center gap-2">
          <input
            id={inputId}
            type="file"
            className="peer sr-only"
            accept={accept}
            multiple={multiple}
            onChange={(event) => {
              if (event.target.files) addFiles(event.target.files)
              event.target.value = ''
            }}
          />
          <label
            htmlFor={inputId}
            className="inline-flex min-h-9 cursor-pointer items-center gap-2 rounded-ws-card border border-ws-line-2 bg-card px-3.5 text-sm font-semibold peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-ws-ink touch:min-h-11"
          >
            <FileText className="size-4" aria-hidden="true" />
            Choose files
          </label>
        </div>
        <span className="text-[13px] text-ws-ink-3">Or drop files here.</span>
        {!online && <span className="text-[13px] font-medium text-ws-amber-ink">Uploads need a connection. Retry when you’re back online.</span>}
      </div>

      {items.length > 0 && (
        <ul aria-label="Files" className="m-0 flex list-none flex-col gap-2 p-0">
          {items.map((item) => {
            const bad = item.status === 'failed' || item.status === 'rejected'
            const statusText = statusCopy(item)
            return (
              <li key={item.id} className="flex items-start gap-3 rounded-ws-card border px-3.5 py-3">
                <Paperclip className="mt-0.5 size-4 shrink-0 text-ws-ink-3" aria-hidden="true" />
                <div className="flex min-w-0 flex-1 flex-col gap-1.5">
                  <div className="flex items-baseline justify-between gap-3 text-sm">
                    <strong className="min-w-0 truncate font-semibold">{item.name}</strong>
                    <span className="shrink-0 tabular-nums text-ws-ink-3">{formatFileSize(item.size)}</span>
                  </div>
                  {(item.status === 'uploading' || item.status === 'queued') && (
                    <Progress label={`Uploading ${item.name}`} value={Math.round(item.progress * 100)} />
                  )}
                  <span role={bad ? 'alert' : 'status'} className={cn('text-[13px]', bad ? 'text-ws-red-ink' : item.status === 'done' ? 'text-ws-success-ink' : 'text-ws-ink-2')}>
                    {statusText}
                  </span>
                </div>
                <div className="flex shrink-0 items-center gap-1">
                  {(item.status === 'failed' || (item.status === 'waiting' && online)) && item.file && (
                    <Button variant="outline" size="sm" onClick={() => retry(item)}>Retry</Button>
                  )}
                  {item.status === 'uploading' || item.status === 'queued' ? (
                    <Button variant="ghost" size="sm" aria-label={`Cancel upload of ${item.name}`} onClick={() => cancel(item)}>Cancel</Button>
                  ) : (
                    <Button variant="ghost" size="sm" aria-label={item.status === 'done' ? `Remove ${item.name}` : `Dismiss ${item.name}`} onClick={() => setItems((list) => list.filter((entry) => entry.id !== item.id))}>
                      {item.status === 'done' ? 'Remove' : 'Dismiss'}
                    </Button>
                  )}
                </div>
              </li>
            )
          })}
        </ul>
      )}
      {countable > 0 && <p role="status" className="m-0 text-[13px] text-ws-ink-3">{attachedCount} of {countable} attached.</p>}
    </div>
  )
}

function statusCopy(item: UploadItem): string {
  switch (item.status) {
    case 'queued': return 'Queued'
    case 'uploading': return `Uploading ${Math.round(item.progress * 100)}%`
    case 'done': return 'Attached'
    case 'waiting': return 'Not uploaded. Retry when you’re back online.'
    case 'failed': return item.error || 'Upload failed'
    case 'rejected': return item.error || 'Not allowed'
  }
}
