import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { Popover } from '@/components/ui/popover'
import type { RoleMode } from '@/lib/bulk-roles'
import { cn } from '@/lib/utils'

const MENU_ITEM = 'flex min-h-10 w-full items-center rounded-lg px-3 text-left text-sm text-ws-ink hover:bg-ws-surface-2 touch:min-h-11'

export interface BulkRoleBarProps {
  count: number
  roleNames: string[]
  busy: boolean
  /** Phones dock the bar full width above the tab bar; wide screens keep it in the list. */
  phone: boolean
  onApply: (role: string, mode: RoleMode) => void
  onClear: () => void
}

/** Selection bar for the Team list: count, add or remove a role for everyone selected, clear. */
export function BulkRoleBar({ count, roleNames, busy, phone, onApply, onClear }: Readonly<BulkRoleBarProps>) {
  return (
    <div
      role="region"
      aria-label="Selected people"
      className={cn(
        'flex flex-wrap items-center gap-2 border border-ws-line bg-ws-paper px-4 py-2.5',
        phone ? 'fixed inset-x-0 bottom-[calc(72px+env(safe-area-inset-bottom))] z-30 border-x-0 border-b-0 shadow-[0_-4px_16px_rgb(0_0_0/0.08)]' : 'rounded-xl',
      )}
    >
      <span className="mr-auto text-sm font-semibold text-ws-ink" aria-live="polite">{count} selected</span>
      <RolePicker mode="add" roleNames={roleNames} disabled={busy} onPick={onApply} />
      <RolePicker mode="remove" roleNames={roleNames} disabled={busy} onPick={onApply} />
      <Button variant="ghost" size="sm" disabled={busy} onClick={onClear}>Clear</Button>
    </div>
  )
}

function RolePicker({ mode, roleNames, disabled, onPick }: Readonly<{ mode: RoleMode; roleNames: string[]; disabled: boolean; onPick: (role: string, mode: RoleMode) => void }>) {
  const [open, setOpen] = useState(false)
  const label = mode === 'add' ? 'Add role' : 'Remove role'
  return (
    <Popover
      open={open}
      onOpenChange={setOpen}
      kind="menu"
      sheet
      label={label}
      width={240}
      trigger={<Button variant="outline" size="sm" disabled={disabled} onClick={() => setOpen(!open)}>{label}</Button>}
    >
      {roleNames.length === 0 ? (
        <p className="px-3 py-2 text-sm text-ws-ink-3">No roles defined</p>
      ) : (
        roleNames.map((role) => (
          <button key={role} type="button" role="menuitem" className={MENU_ITEM} onClick={() => { setOpen(false); onPick(role, mode) }}>
            {role}
          </button>
        ))
      )}
    </Popover>
  )
}
