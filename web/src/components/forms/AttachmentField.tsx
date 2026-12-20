import { useState } from 'react'
import type { Field } from '@/types/undakit'
import { Button, Label } from '@/components/views/StudioPrimitives'
import { Upload } from '@/components/ui/upload'
import { attachmentUrl } from '@/lib/api/files'
import { cn } from '@/lib/utils'
import { Upload as UploadIcon, Trash2, FileText, ExternalLink } from 'lucide-react'
import { attachmentUploadProps } from './attachment-utils'

interface AttachmentFieldProps {
  field: Field
  value: any
  onChange: (fieldname: string, value: any) => void
  disabled: boolean
  error?: string
  compact?: boolean
  label: string
  id: string
  labelClass?: string
  gapClass?: string
}

const TYPE_VERB: Record<string, string> = {
  'Attach Image': 'image',
  'Attach Audio': 'audio',
  Attach: 'file',
}

function filenameFromPath(path: string): string {
  return path.split('/').pop() || path
}

function extFromPath(path: string): string {
  const name = filenameFromPath(path)
  const i = name.lastIndexOf('.')
  return i >= 0 ? name.slice(i).toLowerCase() : ''
}

export function AttachmentField({
  field,
  value,
  onChange,
  disabled,
  error,
  compact,
  label,
  id,
  labelClass,
  gapClass,
}: AttachmentFieldProps) {
  const [replacing, setReplacing] = useState(false)

  const currentPath = typeof value === 'string' ? value : ''
  const hasValue = currentPath.length > 0
  const filename = hasValue ? filenameFromPath(currentPath) : ''
  const ext = hasValue ? extFromPath(currentPath) : ''

  const isImage = field.fieldtype === 'Attach Image'
  const isAudio = field.fieldtype === 'Attach Audio'
  const isPDF = ext === '.pdf'
  const kind = TYPE_VERB[field.fieldtype] || 'file'

  const showUpload = !disabled && (!hasValue || replacing)

  return (
    <div className={gapClass}>
      <Label htmlFor={id} className={labelClass}>{label}</Label>

      {hasValue && !replacing ? (
        <div className="space-y-2">
          {isImage && (
            <a href={attachmentUrl(currentPath)} target="_blank" rel="noreferrer" className="block w-fit">
              <img
                src={attachmentUrl(currentPath)}
                alt={filename}
                className={cn('rounded-md border object-contain', compact ? 'max-h-24' : 'max-h-40')}
              />
            </a>
          )}

          {isAudio && (
            <audio controls src={attachmentUrl(currentPath)} className="w-full" />
          )}

          {!isImage && !isAudio && isPDF && (
            <iframe
              src={attachmentUrl(currentPath)}
              title={filename}
              className="h-64 w-full rounded-md border"
            />
          )}

          <div className="flex flex-wrap items-center justify-between gap-2">
            <a
              href={attachmentUrl(currentPath)}
              target="_blank"
              rel="noreferrer"
              className="inline-flex min-w-0 items-center gap-1.5 text-sm text-muted-foreground hover:text-brand"
              title={filename}
            >
              <FileText className="h-4 w-4 shrink-0" />
              <span className="truncate">{filename}</span>
              <ExternalLink className="h-3 w-3 shrink-0" />
            </a>

            <div className="flex items-center gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={disabled}
                onClick={() => setReplacing(true)}
              >
                <UploadIcon className="mr-1.5 h-3.5 w-3.5" />
                Replace
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                disabled={disabled}
                onClick={() => onChange(field.fieldname, '')}
              >
                <Trash2 className="mr-1.5 h-3.5 w-3.5" />
                Remove
              </Button>
            </div>
          </div>
        </div>
      ) : showUpload ? (
        <div className="space-y-2">
          <Upload
            zoneTitle={`Upload ${kind}`}
            fieldtype={field.fieldtype}
            inputId={id}
            multiple={false}
            onUploaded={(uploaded) => {
              onChange(field.fieldname, uploaded.path)
              setReplacing(false)
            }}
            {...attachmentUploadProps(field)}
          />
          {replacing && (
            <Button type="button" variant="ghost" size="sm" onClick={() => setReplacing(false)}>Keep current file</Button>
          )}
        </div>
      ) : (
        <Button type="button" variant="outline" disabled className="w-full justify-center">
          <UploadIcon className="mr-1.5 h-3.5 w-3.5" />
          Upload {kind}
        </Button>
      )}

      {error && <p className="mt-1 text-sm text-destructive">{error}</p>}
    </div>
  )
}
