import { useState } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Alert } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Field } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { RadioGroup } from '@/components/ui/radio-group'
import { toast } from '@/components/ui/toast'
import { useAuthStore } from '@/lib/auth-store'
import { emailRecord } from '@/lib/api/resources'

interface RecordEmailActionProps {
  readonly doctype: string
  readonly name: string
}

export function RecordEmailAction({ doctype, name }: RecordEmailActionProps) {
  const queryClient = useQueryClient()
  const accountEmail = useAuthStore((state) => state.user?.email ?? '')
  const [open, setOpen] = useState(false)
  const [recipient, setRecipient] = useState('me')
  const [otherEmail, setOtherEmail] = useState('')
  const sendMutation = useMutation({
    mutationFn: () => emailRecord(doctype, name, recipient === 'me' ? 'me' : otherEmail.trim()),
    onSuccess: () => {
      setOpen(false)
      toast.show({ message: 'Record emailed. The activity history was updated.' })
      void queryClient.invalidateQueries({ queryKey: ['resource-history', doctype, name] })
    },
  })

  return (
    <>
      <Button type="button" variant="outline" size="sm" onClick={() => { sendMutation.reset(); setOpen(true) }}>
        Email record
      </Button>
      <Dialog open={open} onOpenChange={(next) => { if (!sendMutation.isPending) setOpen(next) }}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Email this record</DialogTitle>
            <DialogDescription>Send a read-only summary of the visible record fields. The send attempt and outcome appear in Notes and history.</DialogDescription>
          </DialogHeader>
          <RadioGroup
            legend="Send to"
            name="record-recipient"
            value={recipient}
            onValueChange={setRecipient}
            disabled={sendMutation.isPending}
            options={[
              { value: 'me', label: 'Me', hint: accountEmail || 'Your account email' },
              { value: 'other', label: 'Another email address' },
            ]}
          />
          {recipient === 'other' && <Field id="record-recipient-email" label="Recipient email">
            <Input id="record-recipient-email" type="email" autoComplete="email" value={otherEmail} onChange={(event) => { setOtherEmail(event.target.value) }} placeholder="name@example.com" />
          </Field>}
          {sendMutation.error && <Alert summary={sendMutation.error instanceof Error ? sendMutation.error.message : 'Could not send this record.'} />}
          <DialogFooter>
            <Button type="button" variant="outline" disabled={sendMutation.isPending} onClick={() => { setOpen(false) }}>Cancel</Button>
            <Button type="button" disabled={sendMutation.isPending || (recipient === 'other' && !otherEmail.trim())} onClick={() => { sendMutation.mutate() }}>
              {sendMutation.isPending ? 'Sending…' : 'Send email'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  )
}
