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
import { createDashboardExport, fetchDashboardExport, type DashboardExportJob } from '@/lib/api/insights'

const statusTitle = (job?: DashboardExportJob) => {
  if (!job) return 'Email this report'
  if (job.status === 'sent') return 'Your report was sent'
  if (job.status === 'outcome_unknown') return 'We couldn’t confirm delivery'
  return 'Sending your report'
}

const statusDescription = (job: DashboardExportJob | undefined, title: string, period: string) => {
  if (!job) return `Send “${title}” (${period}) as a CSV file.`
  if (job.status === 'sent') return `Sent to ${job.recipient}.`
  if (job.status === 'outcome_unknown') return `Check your inbox for ${job.recipient}.`
  return `Sending to ${job.recipient}.`
}

const statusMessage = (job: DashboardExportJob) => {
  if (job.status === 'queued' || job.status === 'sending') return 'We’re preparing your report and sending it by email…'
  if (job.status === 'sent') return `Your report was emailed to ${job.recipient}.`
  if (job.status === 'outcome_unknown') return 'We couldn’t confirm whether your report was sent. Check your inbox before trying again.'
  return 'We couldn’t confirm delivery. Please check your inbox.'
}

interface EmailDashboardReportProps {
  readonly title: string
  readonly period: string
  readonly csv: string
  readonly disabled?: boolean
}

export function EmailDashboardReport({ title, period, csv, disabled = false }: Readonly<EmailDashboardReportProps>) {
  const accountEmail = useAuthStore((state) => state.user?.email ?? '')
  const [open, setOpen] = useState(false)
  const openDialog = () => { setOpen(true) }
  const closeDialog = () => { setOpen(false) }
  return <>
    <Button type="button" variant="outline" disabled={disabled} onClick={openDialog}>Email report</Button>
    <ReportDialog open={open} title={title} period={period} csv={csv} accountEmail={accountEmail} disabled={disabled} onClose={closeDialog} />
  </>
}

function ReportDialog({ open, title, period, csv, accountEmail, disabled, onClose }: Readonly<{
  readonly open: boolean
  readonly title: string
  readonly period: string
  readonly csv: string
  readonly accountEmail: string
  readonly disabled: boolean
  readonly onClose: () => void
}>) {
  const [recipientChoice, setRecipientChoice] = useState<'me' | 'other'>('me')
  const [otherEmail, setOtherEmail] = useState('')
  const [jobId, setJobId] = useState<string | null>(null)
  const send = useMutation({
    mutationFn: () => createDashboardExport({ title, period, csv, recipient: recipientChoice === 'me' ? 'me' : otherEmail.trim() }),
    onSuccess: (job) => { setJobId(job.id) },
  })
  const status = useQuery({
    queryKey: ['report-export-status', jobId],
    queryFn: () => fetchDashboardExport(jobId ?? ''),
    enabled: jobId !== null,
    refetchInterval: (query) => {
      const current = query.state.data
      return current && current.status !== 'queued' && current.status !== 'sending' ? false : 1500
    },
    retry: false,
  })
  const job = status.data
  const recipientMissing = recipientChoice === 'other' && otherEmail.trim() === ''
  const pending = send.isPending
  const close = (next: boolean) => {
    if (next) return
    if (pending) return
    setJobId(null)
    send.reset()
    onClose()
  }
  const submit = () => { send.mutate() }
  const handleClose = () => { close(false) }

  return <Dialog open={open} onOpenChange={close}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{statusTitle(job)}</DialogTitle>
          <DialogDescription>{statusDescription(job, title, period)}</DialogDescription>
        </DialogHeader>
        {!job && <RecipientFields accountEmail={accountEmail} choice={recipientChoice} otherEmail={otherEmail} pending={pending} onChoice={setRecipientChoice} onEmail={setOtherEmail} />}
        {job && <Alert existing tone={job.status === 'sent' ? 'success' : 'info'} summary={statusMessage(job)} />}
        {(send.error ?? status.error) && <Alert summary={errorMessage(send.error ?? status.error)} />}
        <DialogFooter>
          <Button type="button" variant="outline" disabled={pending} onClick={handleClose}>{job ? 'Close' : 'Cancel'}</Button>
          {!job && <Button type="button" disabled={disabled || pending || !csv || recipientMissing} onClick={submit}>{pending ? 'Sending…' : 'Send report'}</Button>}
        </DialogFooter>
      </DialogContent>
  </Dialog>
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : 'Could not send this report.'
}

function RecipientFields({ accountEmail, choice, otherEmail, pending, onChoice, onEmail }: Readonly<{ readonly accountEmail: string; readonly choice: 'me' | 'other'; readonly otherEmail: string; readonly pending: boolean; readonly onChoice: (value: 'me' | 'other') => void; readonly onEmail: (value: string) => void }>) {
  return <Stack className="gap-3">
    <RadioGroup legend="Send to" name="report-recipient" value={choice} onValueChange={(value) => { onChoice(value as 'me' | 'other') }} disabled={pending} options={[
      { value: 'me', label: 'Me', hint: accountEmail || 'Your account email' },
      { value: 'other', label: 'Another email address' },
    ]} />
    {choice === 'other' && <Field id="report-recipient-email" label="Recipient email"><Input id="report-recipient-email" type="email" autoComplete="email" value={otherEmail} onChange={(event) => { onEmail(event.target.value) }} placeholder="name@example.com" /></Field>}
  </Stack>
}
