import { Button } from '@/components/ui/button'
import { Cluster } from '@/components/ui/stack'

/**
 * The saved report's header actions: Save changes, Rename and Delete on your own report; Save otherwise.
 * Pin to dashboard is added when the caller is an administrator and a dashboard can take the pin.
 */
export function ReportActions({ mine, busy, onSave, onSaveChanges, onRename, onDelete, onPin }: Readonly<{ mine: boolean; busy: boolean; onSave: () => void; onSaveChanges: () => void; onRename: () => void; onDelete: () => void; onPin?: () => void }>) {
  const pin = onPin && <Button type="button" variant="secondary" onClick={onPin}>Pin to dashboard</Button>
  if (!mine) {
    return (
      <Cluster className="flex-wrap items-center gap-2">
        <Button type="button" variant="primary" onClick={onSave}>Save</Button>
        {pin}
      </Cluster>
    )
  }
  return (
    <Cluster className="flex-wrap items-center gap-2">
      <Button type="button" variant="primary" disabled={busy} busy={busy} onClick={onSaveChanges}>Save changes</Button>
      <Button type="button" variant="secondary" onClick={onRename}>Rename</Button>
      {pin}
      <Button type="button" variant="danger-quiet" onClick={onDelete}>Delete</Button>
    </Cluster>
  )
}
