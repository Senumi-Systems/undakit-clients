import { useId, useState } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Button } from '@/components/ui/button'
import { CardDescription } from '@/components/ui/card'
import { Dialog, DialogContent, DialogFooter, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { SelectField } from '@/components/ui/select-field'
import { Stack } from '@/components/ui/stack'
import { pinToDashboard, type SavedQuestion } from '@/lib/api/explore'
import type { DashboardDefinition } from '@/lib/api/insights'
import { failureText, isFull, limitText } from './pin-model'

export interface PinDialogProps {
  /** The dashboards the caller can pin to. The picker shows only when there is more than one. */
  dashboards: readonly DashboardDefinition[]
  initialDashboard: string
  initialLabel: string
  question: SavedQuestion
  onClose: () => void
  /** Called once the tile is pinned, with the dashboard it went to. */
  onPinned: (dashboard: DashboardDefinition) => void
}

/** Pin to dashboard: a tile name and, when there is more than one dashboard, which one. Admin only; the caller checks that. */
export function PinDialog({ dashboards, initialDashboard, initialLabel, question, onClose, onPinned }: Readonly<PinDialogProps>) {
  const [dashboardName, setDashboardName] = useState(initialDashboard)
  const [label, setLabel] = useState(initialLabel)
  const [tried, setTried] = useState(false)
  const chosen = dashboards.find((item) => item.name === dashboardName)
  const full = isFull(chosen)
  const trimmed = label.trim()
  const pin = usePin(chosen, { label: trimmed, question }, onPinned)

  const submit = () => {
    if (pin.isPending || full || chosen === undefined) return
    if (trimmed === '') {
      setTried(true)
      return
    }
    pin.mutate()
  }

  return (
    <Dialog open onOpenChange={(open) => { if (!open) onClose() }}>
      <DialogContent showCloseButton={false} className="max-w-[calc(100%-2rem)] gap-4 p-5 sm:max-w-[440px] max-tablet:top-auto max-tablet:right-0 max-tablet:bottom-0 max-tablet:left-0 max-tablet:w-full max-tablet:max-w-none max-tablet:translate-x-0 max-tablet:translate-y-0 max-tablet:rounded-t-[20px] max-tablet:rounded-b-none">
        <DialogTitle className="text-lg font-bold">Pin to dashboard</DialogTitle>
        <Stack className="gap-4">
          <NameField label={label} empty={tried && trimmed === ''} onChange={setLabel} onEnter={submit} />
          {dashboards.length > 1 && <DashboardField dashboards={dashboards} value={dashboardName} onChange={setDashboardName} />}
          {full && <CardDescription role="alert" className="text-xs font-semibold text-ws-ink-2">{limitText(chosen?.label ?? '')}</CardDescription>}
          {!full && pin.isError && <CardDescription role="alert" className="text-xs font-semibold text-ws-red">{failureText(pin.error, chosen?.label ?? '')}</CardDescription>}
        </Stack>
        <DialogFooter className="m-0 flex-col-reverse gap-2 border-0 bg-transparent p-0 tablet:flex-row tablet:justify-end">
          <Button type="button" variant="secondary" className="h-12 min-h-12 w-full tablet:h-9 tablet:min-h-9 tablet:w-auto" onClick={onClose}>Cancel</Button>
          <Button type="button" variant="primary" className="h-12 min-h-12 w-full tablet:h-9 tablet:min-h-9 tablet:w-auto" disabled={full || pin.isPending} busy={pin.isPending} onClick={submit}>Pin to dashboard</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

// The tile name, with the words it shows as, and the refusal when it is empty.
function NameField({ label, empty, onChange, onEnter }: Readonly<{ label: string; empty: boolean; onChange: (value: string) => void; onEnter: () => void }>) {
  const id = useId()
  return (
    <Stack className="gap-1.5">
      <Label htmlFor={id} className="text-[13px] font-semibold text-ws-ink-2">Tile name</Label>
      <Input id={id} value={label} onChange={(event) => { onChange(event.target.value) }} onKeyDown={(event) => { if (event.key === 'Enter') { event.preventDefault(); onEnter() } }} aria-invalid={empty || undefined} aria-describedby={`${id}-hint`} />
      <CardDescription id={`${id}-hint`} role={empty ? 'alert' : undefined} className={empty ? 'text-xs font-semibold text-ws-red' : 'text-xs text-ws-ink-3'}>
        {empty ? 'Give the tile a name.' : `Shows as “Pinned · ${label.trim() || 'name'}”.`}
      </CardDescription>
    </Stack>
  )
}

// The dashboard the tile goes to, when there is more than one to choose.
function DashboardField({ dashboards, value, onChange }: Readonly<{ dashboards: readonly DashboardDefinition[]; value: string; onChange: (value: string) => void }>) {
  const id = useId()
  return (
    <Stack className="gap-1.5">
      <Label htmlFor={id} className="text-[13px] font-semibold text-ws-ink-2">Dashboard</Label>
      <SelectField id={id} value={value} options={dashboards.map((item) => ({ value: item.name, label: item.label }))} onChange={(event) => { onChange(event.target.value) }} />
    </Stack>
  )
}

// The mutation that pins the tile; on success the dashboards are refreshed and the dashboard it went to is reported.
function usePin(dashboard: DashboardDefinition | undefined, request: { label: string; question: SavedQuestion }, onPinned: (dashboard: DashboardDefinition) => void) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: () => pinToDashboard(dashboard?.name ?? '', request),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['insights', 'dashboards'] })
      if (dashboard) onPinned(dashboard)
    },
  })
}
