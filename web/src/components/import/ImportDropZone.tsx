import { useId, useRef, useState, type DragEvent } from 'react'
import { Button } from '@/components/ui/button'
import { importFileProblem, IMPORT_MAX_ROWS } from '@/lib/api/csv-import'
import { cn } from '@/lib/utils'

/**
 * Reads a CSV file chosen or dropped on this device. Nothing is sent until Import, so the
 * limits are stated here, before the drop. A file that breaks them is refused in place.
 */
export function ImportDropZone({ onFile }: { onFile: (file: File) => void }) {
  const inputId = useId()
  const input = useRef<HTMLInputElement>(null)
  const [dragging, setDragging] = useState(false)
  const [problem, setProblem] = useState<string | null>(null)

  const choose = (next: File | undefined) => {
    if (!next) return
    const why = importFileProblem(next)
    setProblem(why)
    if (!why) onFile(next)
  }
  const onDrop = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault()
    setDragging(false)
    choose(event.dataTransfer.files[0])
  }

  return (
    <div className="space-y-2">
      <div
        onDragOver={(event) => { event.preventDefault(); setDragging(true) }}
        onDragLeave={() => setDragging(false)}
        onDrop={onDrop}
        className={cn('flex flex-col items-center gap-2 rounded-ws-card border border-dashed p-6 text-center', dragging ? 'border-ws-accent bg-ws-sel' : 'border-ws-line-control')}
      >
        <p className="m-0 text-sm font-semibold">{dragging ? 'Drop to read the file' : 'Drop a CSV file here'}</p>
        <p className="m-0 text-[13px] text-ws-ink-3">
          CSV only, up to {IMPORT_MAX_ROWS.toLocaleString('en-US')} rows and 5 MB. The first row should be the column names.
        </p>
        <input
          id={inputId}
          ref={input}
          type="file"
          accept=".csv,text/csv"
          aria-label="CSV file"
          className="sr-only"
          onChange={(event) => { choose(event.target.files?.[0]); event.target.value = '' }}
        />
        <Button type="button" variant="secondary" onClick={() => input.current?.click()}>Choose a file</Button>
        {/* TODO(design-data): "Use the sample file" and "Download the template" need sample CSV content per record type; the Engine has none. */}
      </div>
      {problem && <p role="alert" className="m-0 text-sm text-destructive">{problem}</p>}
    </div>
  )
}
