import { useEffect, useId, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { Search } from 'lucide-react'
import { Kbd } from './kbd'
import { cn } from '@/lib/utils'

export interface CommandItem {
  id: string
  label: string
  /** Shown after the label in muted text: the place or the kind ("in Sales", "Customer"). */
  detail?: string
  icon?: ReactNode
  shortcut?: string[] | string
  onSelect: () => void
}

/** Groups render in the order given. The drawn order is Actions, Recent, Pages, then Records (record results, after Pages). */
export interface CommandGroup {
  label: string
  items: CommandItem[]
}

export interface CommandPaletteProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  /** Controlled query. The caller filters groups; server records should be debounced by the caller (150 ms). */
  query: string
  onQueryChange: (query: string) => void
  groups: CommandGroup[]
  /** Accessible name of the dialog. */
  label?: string
  placeholder?: string
  emptyText?: string
}

export const PLACEHOLDER = 'Type a page, a name, or what you want to do'
export const EMPTY_TEXT = 'Nothing matches. Try a page or a name.'

/**
 * Find any page, record or action by typing. A combobox over grouped results: arrows
 * move the active row, Enter runs it and closes, Esc closes. Ctrl or Cmd+K opening is
 * the caller's job. Focus returns to the opener when it closes.
 */
export function CommandPalette({ open, onOpenChange, query, onQueryChange, groups, label = 'Command palette', placeholder = PLACEHOLDER, emptyText = EMPTY_TEXT }: CommandPaletteProps) {
  const id = useId()
  const [active, setActive] = useState(0)
  const input = useRef<HTMLInputElement>(null)
  const flat = groups.flatMap((group) => group.items)
  const current = flat[Math.min(active, flat.length - 1)]
  const optionId = (item: CommandItem) => `${id}-opt-${item.id}`

  useEffect(() => {
    if (!open) return
    const opener = document.activeElement
    input.current?.focus()
    return () => {
      if (opener instanceof HTMLElement && opener.isConnected) opener.focus()
    }
  }, [open])

  if (!open) return null

  const close = () => onOpenChange(false)
  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'Escape') {
      event.preventDefault()
      close()
      return
    }
    if (flat.length === 0) return
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault()
      const step = event.key === 'ArrowDown' ? 1 : -1
      setActive((index) => (index + step + flat.length) % flat.length)
    } else if (event.key === 'Enter' && current) {
      event.preventDefault()
      close()
      current.onSelect()
    }
  }

  return createPortal(
    <div className="fixed inset-0 z-[70] flex items-start justify-center px-4 pt-[10vh] max-tablet:px-4 max-tablet:pt-[90px]">
      <div aria-hidden="true" onClick={close} className="absolute inset-0 bg-[rgba(15,15,18,0.4)]" />
      <div
        role="dialog"
        aria-modal="true"
        aria-label={label}
        className="relative flex max-h-[70vh] w-full max-w-[640px] flex-col overflow-hidden rounded-[16px] border border-ws-line bg-ws-paper shadow-[0_24px_60px_var(--ws-shade-3)] animate-[ws-in_160ms_ease-out] motion-reduce:animate-none"
      >
        <div className="flex items-center gap-2.5 border-b border-ws-line px-3.5">
          <Search className="size-[18px] shrink-0 text-ws-ink-3" aria-hidden="true" />
          <input
            ref={input}
            type="text"
            role="combobox"
            aria-expanded="true"
            aria-controls={`${id}-list`}
            aria-autocomplete="list"
            aria-activedescendant={current ? optionId(current) : undefined}
            aria-label={placeholder}
            placeholder={placeholder}
            value={query}
            onChange={(event) => {
              setActive(0)
              onQueryChange(event.target.value)
            }}
            onKeyDown={onKeyDown}
            className="h-[52px] min-w-0 flex-1 border-0 bg-transparent text-base text-ws-ink outline-none placeholder:text-ws-ink-3"
          />
          <Kbd keys="Esc" />
        </div>
        <div id={`${id}-list`} role="listbox" aria-label={label} className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-1.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          {groups.map((group) => (
            <div key={group.label} role="group" aria-label={group.label}>
              {group.items.length > 0 ? <div className="px-2.5 pt-2 pb-1 text-xs font-semibold text-ws-ink-3" aria-hidden="true">{group.label}</div> : null}
              {group.items.map((item) => {
                const isActive = current === item
                return (
                  <div
                    key={item.id}
                    id={optionId(item)}
                    role="option"
                    aria-selected={isActive}
                    onPointerMove={() => setActive(flat.indexOf(item))}
                    onClick={() => {
                      close()
                      item.onSelect()
                    }}
                    className={cn('flex min-h-10 cursor-pointer items-center gap-2.5 rounded-lg px-2.5 text-sm text-ws-ink', isActive ? 'bg-ws-sel' : 'hover:bg-ws-surface-2')}
                  >
                    {item.icon ? <span className="grid place-items-center text-ws-ink-3 [&_svg]:size-4" aria-hidden="true">{item.icon}</span> : null}
                    <span className="min-w-0 flex-1 truncate">
                      <span className="font-semibold">{item.label}</span>
                      {item.detail ? <span className="ml-1.5 text-ws-ink-3">{item.detail}</span> : null}
                    </span>
                    {item.shortcut ? <Kbd keys={item.shortcut} /> : null}
                  </div>
                )
              })}
            </div>
          ))}
          {flat.length === 0 && query.trim() ? <p className="m-0 px-3 py-6 text-center text-sm text-ws-ink-2">{emptyText}</p> : null}
        </div>
        <div className="flex items-center gap-3.5 border-t border-ws-line bg-ws-surface px-3.5 py-2 text-xs text-ws-ink-3">
          <span className="inline-flex items-center gap-1.5"><Kbd keys="↑↓" />move</span>
          <span className="inline-flex items-center gap-1.5"><Kbd keys="Enter" />open</span>
          <span className="inline-flex items-center gap-1.5"><Kbd keys="Esc" />close</span>
        </div>
      </div>
    </div>,
    document.body,
  )
}
