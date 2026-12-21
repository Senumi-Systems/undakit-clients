import { useState } from 'react'
import { useMutation, useQuery } from '@tanstack/react-query'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Alert } from '@/components/ui/alert'
import { Field } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { RadioGroup } from '@/components/ui/radio-group'
import { Stack } from '@/components/ui/stack'
import { useAuthStore } from '@/lib/auth-store'
import { createRecordExport, fetchRecordExport, type ExportJob, type ExportRequest } from '@/lib/api/resources'

interface EmailExportActionProps {
  readonly doctype: string
  readonly request?: Partial<ExportRequest>
  readonly label?: string
}

const isActive = (job?: ExportJob) => job?.status === 'queued' || job?.status === 'sending'
const titleFor = (job?: ExportJob) => {
  if (!job) return 'Send a copy by email'
  if (job.status === 'sent') return 'Your file was sent'
  if (job.status === 'outcome_unknown') return 'We couldn’t confirm delivery'
  return 'Sending your file'
}
const descriptionFor = (job?: ExportJob) => {
  if (!job) return 'Choose who should receive the file and whether you want a PDF or CSV.'
  if (job.status === 'sent') return `Sent to ${job.recipient}.`
  if (job.status === 'outcome_unknown') return `Check your inbox for ${job.recipient}.`
  return `Sending to ${job.recipient}.`
}
const messageFor = (job: ExportJob) => {
  if (isActive(job)) return 'We’re preparing your file and sending it by email…'
  if (job.status === 'sent') return `Your file was emailed to ${job.recipient}.`
  if (job.status === 'outcome_unknown') return 'We couldn’t confirm whether your file was sent. Check your inbox before trying again.'
  return 'We couldn’t confirm the delivery. Please check your inbox.'
}
const errorText = (error: unknown) => error instanceof Error ? error.message : 'Could not send this export.'

export function EmailExportAction({ doctype, request, label }: Readonly<EmailExportActionProps>) {
  const accountEmail = useAuthStore((state) => state.user?.email ?? '')
  const [open, setOpen] = useState(false)
  const [choice, setChoice] = useState<'me' | 'other'>('me')
  const [otherEmail, setOtherEmail] = useState('')
  const [format, setFormat] = useState<'csv' | 'pdf'>('pdf')
  const [jobId, setJobId] = useState<string | null>(null)
  const send = useMutation({
    mutationFn: () => createRecordExport(doctype, { ...request, format, recipient: choice === 'me' ? 'me' : otherEmail.trim() }),
    onSuccess: (job) => { setJobId(job.id) },
  })
  const status = useQuery({
    queryKey: ['record-export-status', doctype, jobId],
    queryFn: () => fetchRecordExport(doctype, jobId ?? ''),
    enabled: open && jobId !== null,
    refetchInterval: (query) => isActive(query.state.data) ? 1500 : false,
    retry: false,
  })
  const job = status.data
  const pending = send.isPending
  const close = (next: boolean) => {
    if (next || pending) return
    setOpen(false)
    setJobId(null)
    send.reset()
  }
  const start = () => {
    if (!pending && !(choice === 'other' && !otherEmail.trim())) send.mutate()
  }
  const showDialog = () => {
    setJobId(null)
    send.reset()
    setOpen(true)
  }

  return <>
    <Button type="button" variant="secondary" disabled={pending} onClick={showDialog}>{label ?? 'Email export'}</Button>
    <Dialog open={open} onOpenChange={close}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{titleFor(job)}</DialogTitle>
          <DialogDescription>{descriptionFor(job)}</DialogDescription>
        </DialogHeader>
        {!job && <ExportFields accountEmail={accountEmail} choice={choice} email={otherEmail} format={format} pending={pending} onChoice={setChoice} onEmail={setOtherEmail} onFormat={setFormat} />}
        {job && <Alert existing tone={job.status === 'sent' ? 'success' : 'info'} summary={messageFor(job)} />}
        {(send.error ?? status.error) && <Alert summary={errorText(send.error ?? status.error)} />}
        <DialogFooter>
          <Button type="button" variant="outline" disabled={pending} onClick={() => { close(false) }}>{job ? 'Close' : 'Cancel'}</Button>
          {!job && <Button type="button" disabled={pending || (choice === 'other' && !otherEmail.trim())} onClick={start}>{pending ? 'Sending…' : 'Send export'}</Button>}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  </>
}

function ExportFields({ accountEmail, choice, email, format, pending, onChoice, onEmail, onFormat }: Readonly<{
  readonly accountEmail: string
  readonly choice: 'me' | 'other'
  readonly email: string
  readonly format: 'csv' | 'pdf'
  readonly pending: boolean
  readonly onChoice: (value: 'me' | 'other') => void
  readonly onEmail: (value: string) => void
  readonly onFormat: (value: 'csv' | 'pdf') => void
}>) {
  return <Stack className="gap-3">
    <RadioGroup legend="Send to" name="export-recipient" value={choice} onValueChange={(value) => { onChoice(value as 'me' | 'other') }} disabled={pending} options={[
      { value: 'me', label: 'Me', hint: accountEmail || 'Your account email' },
      { value: 'other', label: 'Another email address' },
    ]} />
    <RadioGroup legend="File format" name="export-format" value={format} onValueChange={(value) => { onFormat(value as 'csv' | 'pdf') }} disabled={pending} options={[
      { value: 'pdf', label: 'PDF', hint: 'Formatted table report' },
      { value: 'csv', label: 'CSV', hint: 'Spreadsheet file' },
    ]} />
    {choice === 'other' && <Field id="export-recipient-email" label="Recipient email"><Input id="export-recipient-email" type="email" autoComplete="email" value={email} onChange={(event) => { onEmail(event.target.value) }} placeholder="name@example.com" /></Field>}
  </Stack>
}
