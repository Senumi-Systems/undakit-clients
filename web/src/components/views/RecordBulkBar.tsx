import { useState, type ReactNode } from 'react'
import { Button } from '@/components/ui/button'
import { DesignIcon } from '@/components/ui/design-icon'
import { Kbd } from '@/components/ui/kbd'
import { Popover } from '@/components/ui/popover'
import { cn } from '@/lib/utils'
import { splitBulkActions, type BulkAction, type BulkMenuItem } from './record-bulk-actions'

// The bulk bar: the selection's count, its actions and Clear, in the toolbar's footprint. Actions name
// their effect. Up to four show as buttons; with more, the first three show and the rest sit in More.
// A row of actions with a menu (Change group) opens its own menu. Esc clears the selection (the list).

export interface RecordBulkBarProps {
  count: number
  actions: BulkAction[]
  busy: boolean
  onClear: () => void
  /** Words after the count, such as the scope of the actions. */
  note?: ReactNode
  extra?: ReactNode
}

const itemClass = 'flex w-full min-h-[34px] items-center gap-2 rounded-md px-2.5 text-left text-sm text-ws-ink hover:bg-ws-surface-2'

function menuItems(action: BulkAction): BulkMenuItem[] {
  return action.menu ?? (action.onSelect ? [{ label: action.label, onSelect: action.onSelect }] : [])
}

function BulkMenuButton({ action, busy, label, items }: { action: BulkAction; busy: boolean; label: string; items: BulkMenuItem[] }) {
  const [open, setOpen] = useState(false)
  return (
    <Popover
      open={open}
      onOpenChange={setOpen}
      kind="menu"
      label={label}
      title={null}
      width={220}
      trigger={
        <Button type="button" variant="secondary" disabled={busy} aria-label={action.label} onClick={() => setOpen((current) => !current)}>
          {action.label}
          <DesignIcon name="chevronDown" size={14} />
        </Button>
      }
    >
      {items.map((item) => (
        <button key={item.label} type="button" role="menuitem" className={itemClass} onClick={() => { setOpen(false); item.onSelect() }}>{item.label}</button>
      ))}
    </Popover>
  )
}

function BulkActionButton({ action, busy }: { action: BulkAction; busy: boolean }) {
  if (action.menu) return <BulkMenuButton action={action} busy={busy} label={action.label} items={action.menu} />
  return (
    <Button type="button" variant={action.danger ? 'danger-quiet' : 'secondary'} disabled={busy} onClick={action.onSelect}>
      {action.danger && <DesignIcon name="trash" size={16} />}
      {action.label}
    </Button>
  )
}

function MoreMenu({ actions, busy }: { actions: BulkAction[]; busy: boolean }) {
  const [open, setOpen] = useState(false)
  const items = actions.flatMap(menuItems)
  return (
    <Popover
      open={open}
      onOpenChange={setOpen}
      kind="menu"
      label="More"
      title={null}
      width={220}
      trigger={<Button type="button" variant="secondary" disabled={busy} aria-label="More actions" onClick={() => setOpen((current) => !current)}>More<DesignIcon name="chevronDown" size={14} /></Button>}
    >
      {items.map((item) => (
        <button key={item.label} type="button" role="menuitem" className={itemClass} onClick={() => { setOpen(false); item.onSelect() }}>{item.label}</button>
      ))}
    </Popover>
  )
}

export function RecordBulkBar({ count, actions, busy, onClear, note, extra }: RecordBulkBarProps) {
  const { buttons, more } = splitBulkActions(actions)
  return (
    <div
      role="toolbar"
      aria-label="Selected rows"
      className={cn(
        'absolute inset-x-0 top-3 z-10 flex min-h-9 flex-wrap items-center gap-2 rounded-[10px] bg-ws-sel py-0.5 pl-3 pr-1.5 animate-[ws-in_160ms_cubic-bezier(.23,1,.32,1)] motion-reduce:animate-none',
        '@max-[760px]/ws:fixed @max-[760px]/ws:inset-x-2 @max-[760px]/ws:top-auto @max-[760px]/ws:z-30 @max-[760px]/ws:bg-ws-paper @max-[760px]/ws:shadow-[0_12px_30px_var(--ws-shade-3)] @max-[760px]/ws:[bottom:calc(var(--undakit-mobile-bottom-bar-height)+8px+env(safe-area-inset-bottom))]',
      )}
    >
      <strong className="text-sm">{`${count} selected`}</strong>
      {note}
      <Button type="button" variant="quiet" onClick={onClear}>Clear<Kbd keys="Esc" /></Button>
      <span className="flex-1" />
      {buttons.map((action) => <BulkActionButton key={action.id} action={action} busy={busy} />)}
      {more.length > 0 && <MoreMenu actions={more} busy={busy} />}
      {extra}
    </div>
  )
}
