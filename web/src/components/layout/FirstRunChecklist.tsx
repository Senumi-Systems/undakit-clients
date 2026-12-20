import { Check } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Progress } from '@/components/ui/progress'
import { cn } from '@/lib/utils'

export interface FirstRunItem {
  id: string
  title: string
  detail: string
  done: boolean
  /** Opens the real screen for this step; items without it render no action. */
  onOpen?: () => void
  openLabel?: string
}

// TODO(design-data): nothing mounts this yet. Engine has no setup-progress endpoint; the caller needs
// per-step counts from the workspace API, a "workspace is new" signal for the home page, and an owner
// dismissal record (Engine-side). Assistant offer stays disabled until the assistant PR.
/** Setup checklist for a new workspace: each open item goes to the real screen, and progress is counted from the items.
 * Items, done state and the owner's dismissal come from the caller; the view holds no business data. */
export function FirstRunChecklist({ title, items, assistant, onDismiss }: {
  title: string
  items: FirstRunItem[]
  /** Assistant offer: disabled with its reason until the assistant is connected. */
  assistant?: { label: string; disabledReason: string }
  onDismiss?: () => void
}) {
  const done = items.filter((item) => item.done).length
  return (
    <section aria-labelledby="first-run-title" className="flex flex-col gap-4 rounded-ws-card border bg-card p-5">
      <header className="flex flex-col gap-1">
        <h2 id="first-run-title" className="m-0 text-[17px] font-semibold">{title}</h2>
      </header>
      <Progress label="Setup progress" value={done} max={items.length} valueText={`${done} of ${items.length}`} />
      <ol className="m-0 flex list-none flex-col gap-2 p-0">
        {items.map((item) => (
          <li key={item.id} className={cn('flex items-center gap-3 rounded-ws-card border px-3.5 py-3', item.done ? 'bg-ws-surface-2' : 'bg-card')}>
            <span className={cn('grid size-5 shrink-0 place-items-center rounded-full border', item.done ? 'border-ws-success-ink text-ws-success-ink' : 'border-ws-line-strong')} aria-hidden="true">
              {item.done && <Check className="size-3.5" />}
            </span>
            <span className="flex min-w-0 flex-1 flex-col">
              <strong className={cn('text-sm font-semibold', item.done && 'text-ws-ink-3 line-through')}>{item.title}</strong>
              <span className="text-[13px] text-ws-ink-3">{item.detail}</span>
            </span>
            {!item.done && item.onOpen && <Button variant="outline" size="sm" onClick={item.onOpen}>{item.openLabel ?? 'Open'}</Button>}
          </li>
        ))}
      </ol>
      {assistant && (
        <div className="flex flex-col gap-1 text-sm">
          <Button variant="outline" disabled aria-describedby="first-run-assistant-reason">{assistant.label}</Button>
          <span id="first-run-assistant-reason" className="text-[13px] text-ws-ink-3">{assistant.disabledReason}</span>
        </div>
      )}
      {onDismiss && <div><Button variant="ghost" size="sm" onClick={onDismiss}>Hide this checklist</Button></div>}
    </section>
  )
}

