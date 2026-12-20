import { useEffect, useRef, useState, type KeyboardEvent, type ReactNode, type Ref } from 'react'
import { createPortal } from 'react-dom'
import { Loader2, X } from 'lucide-react'
import { cn } from '@/lib/utils'
import { Avatar } from './avatar'
import { useAnchoredPopover, type AnchoredOptions } from './anchored-popover'
import { useFieldContext } from './field-context'

const MATCH_ANCHOR: AnchoredOptions = { matchAnchor: true }

export interface ComboboxOption {
  value: string
  label: string
  /** Second search field, shown under the name in small type. */
  detail?: string
  /** Key number on the right, for example a code. */
  keyNumber?: string
}

export interface ComboboxProps {
  id: string
  /** Accessible name of the box and the list. */
  label: string
  options: ComboboxOption[]
  /** Text in the box while it is closed: the picked record's name. */
  displayValue: string
  /** What the person has typed while the list is open. */
  query: string
  onQueryChange: (query: string) => void
  onSelect: (option: ComboboxOption) => void
  /** Called each time the list opens, so the parent can load its rows only then. */
  onOpen?: () => void
  /** Shows a clear button while a value is picked. */
  onClear?: () => void
  /** Says what you can search by. */
  placeholder?: string
  /** Text under the box when there are no rows, for example "Type to search...". Default: the no-match copy. */
  status?: string
  /** Record type in words, for the add row: "No customer called “q”. Add “q” as a new customer." */
  noun?: string
  /** When set, a no-match list offers to add the typed text as a new record. */
  onCreate?: (query: string) => void
  loading?: boolean
  disabled?: boolean
  invalid?: boolean
  onKeyDown?: (event: KeyboardEvent<HTMLInputElement>) => void
  inputRef?: Ref<HTMLInputElement>
  className?: string
  /** A table cell or quick-create row: the box is the row height less 8 px, so picking a value never grows the row. */
  compact?: boolean
}

// Marks the first run of the typed letters in a name, case-insensitively.
function highlight(text: string, query: string): ReactNode {
  const term = query.trim()
  const index = term ? text.toLowerCase().indexOf(term.toLowerCase()) : -1
  if (index < 0) return text
  return (
    <>
      {text.slice(0, index)}
      <mark className="bg-transparent font-bold underline">{text.slice(index, index + term.length)}</mark>
      {text.slice(index + term.length)}
    </>
  )
}

// Searches one record among many. The parent owns the options and the query (it
// may search the server); this component owns the list: open and close, the active
// row, keys, and the pick. Arrows move, Enter picks, Escape closes, Tab leaves the
// box with the value it had. Rows pick on mouse down-up, so the box does not blur first.
export function Combobox({
  id, label, options, displayValue, query, onQueryChange, onSelect, onOpen, onClear, placeholder, status, noun, onCreate,
  loading = false, disabled = false, invalid = false, onKeyDown, inputRef, className, compact = false,
}: ComboboxProps) {
  const field = useFieldContext()
  const [open, setOpen] = useState(false)
  const [active, setActive] = useState(-1)
  const boxRef = useRef<HTMLDivElement | null>(null)
  const popupRef = useRef<HTMLDivElement | null>(null)
  const setPopup = useAnchoredPopover<HTMLDivElement>(boxRef, open, MATCH_ANCHOR)
  const suppressOpen = useRef(false)
  const listId = `${id}-listbox`

  const openList = () => {
    setOpen(true)
    onOpen?.()
  }

  const close = () => {
    setOpen(false)
    setActive(-1)
    onQueryChange('')
  }

  useEffect(() => {
    if (!open) return
    const closeOnOutside = (event: MouseEvent) => {
      const target = event.target as Node
      if (boxRef.current?.contains(target) || popupRef.current?.contains(target)) return
      setOpen(false)
      setActive(-1)
      onQueryChange('')
    }
    document.addEventListener('mousedown', closeOnOutside)
    return () => document.removeEventListener('mousedown', closeOnOutside)
  }, [open, onQueryChange])

  const select = (option: ComboboxOption) => {
    onSelect(option)
    setOpen(false)
    setActive(-1)
    suppressOpen.current = true
    window.requestAnimationFrame(() => boxRef.current?.querySelector('input')?.focus())
  }

  const moveActive = (step: number) => {
    setActive((current) => (options.length === 0 ? -1 : Math.min(options.length - 1, Math.max(0, current + step))))
  }

  const handleKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault()
      if (!open) {
        openList()
        setActive(0)
        return
      }
      moveActive(event.key === 'ArrowDown' ? 1 : -1)
      return
    }
    if (event.key === 'Enter' && open && active >= 0 && options[active]) {
      event.preventDefault()
      select(options[active])
      return
    }
    if (event.key === 'Escape' && open) {
      event.preventDefault()
      event.stopPropagation()
      close()
      return
    }
    if (event.key === 'Tab') setOpen(false)
    onKeyDown?.(event)
  }

  const trimmed = query.trim()
  const showClear = Boolean(onClear && displayValue && !open && !disabled)
  const canCreate = Boolean(onCreate && noun && trimmed && options.length === 0)
  const emptyText = status ?? (noun && trimmed ? `No ${noun} called “${trimmed}”.` : 'No results.')
  const showStatus = options.length === 0
  const popup = (
    <div
      ref={(element) => {
        popupRef.current = element
        setPopup(element)
      }}
      className="ws-pop fixed z-[75] max-h-60 overflow-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden rounded-ws-card border border-ws-line bg-ws-paper p-1 shadow-[0_18px_48px_var(--ws-shade-3)]"
    >
      {!showStatus && (
        <ul id={listId} role="listbox" aria-label={label} className="m-0 list-none p-0">
          {options.map((option, index) => (
            <li
              key={option.value}
              id={`${listId}-${index}`}
              role="option"
              aria-selected={index === active}
              onMouseDown={(event) => event.preventDefault()}
              onMouseEnter={() => setActive(index)}
              onClick={() => select(option)}
              className={cn('flex cursor-pointer items-center gap-2.5 rounded-lg px-2.5 py-2', index === active && 'bg-ws-sel')}
            >
              <Avatar name={option.label} />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[13px] font-bold text-ws-ink">{highlight(option.label, query)}</span>
                {option.detail && <span className="block truncate text-xs text-ws-ink-3">{highlight(option.detail, query)}</span>}
              </span>
              {option.keyNumber && <span className="shrink-0 text-xs tabular-nums text-ws-ink-3">{option.keyNumber}</span>}
            </li>
          ))}
        </ul>
      )}
      {showStatus && (
        <div role="status" className="p-2.5 text-[13px] text-ws-ink-3">
          {canCreate ? (
            <>
              {emptyText}{' '}
              <button type="button" onMouseDown={(event) => event.preventDefault()} onClick={() => onCreate?.(trimmed)} className="font-semibold text-ws-ink underline underline-offset-2">
                Add “{trimmed}” as a new {noun}
              </button>
            </>
          ) : (
            emptyText
          )}
        </div>
      )}
    </div>
  )

  return (
    <div ref={boxRef} className={cn('relative min-w-0', className)}>
      <input
        ref={inputRef}
        id={id}
        type="text"
        role="combobox"
        aria-label={field ? undefined : label}
        aria-expanded={open && !disabled}
        aria-controls={listId}
        aria-autocomplete="list"
        aria-invalid={invalid || undefined}
        aria-activedescendant={open && active >= 0 && active < options.length ? `${listId}-${active}` : undefined}
        autoComplete="off"
        placeholder={placeholder}
        value={open ? query : displayValue}
        disabled={disabled}
        onFocus={() => {
          if (suppressOpen.current) {
            suppressOpen.current = false
            return
          }
          openList()
          onQueryChange('')
        }}
        onChange={(event) => {
          onQueryChange(event.target.value)
          openList()
          setActive(0)
        }}
        onKeyDown={handleKeyDown}
        className={cn(
          'flex w-full min-w-0 rounded-[8px] border-[1.5px] bg-ws-paper px-2.5 text-sm text-ws-ink outline-none transition-[border-color,box-shadow] duration-[120ms] placeholder:text-ws-ink-3 focus-visible:border-ws-accent focus-visible:shadow-[0_0_0_3px_color-mix(in_srgb,var(--ws-accent)_25%,transparent)] focus-visible:outline-none disabled:cursor-not-allowed disabled:bg-ws-surface-2 disabled:text-ws-ink-3 touch:min-h-11 touch:text-base',
          compact ? 'h-[calc(var(--ws-row-h)-8px)]' : 'h-9',
          showClear || loading ? 'pr-9' : '',
          invalid ? 'border-ws-red' : 'border-ws-line-control',
        )}
      />
      {loading && (
        <span aria-hidden="true" className="pointer-events-none absolute top-1/2 right-2.5 grid -translate-y-1/2 place-items-center text-ws-ink-3">
          <Loader2 size={16} className="animate-spin" />
        </span>
      )}
      {onClear && showClear && (
        <button
          type="button"
          tabIndex={-1}
          aria-label={`Clear ${label}`}
          onClick={() => { onClear(); onQueryChange('') }}
          className="absolute top-1/2 right-2 grid size-6 -translate-y-1/2 place-items-center rounded-md text-ws-ink-3 hover:bg-ws-surface-2 hover:text-ws-ink"
        >
          <X size={14} />
        </button>
      )}
      {open && !disabled && createPortal(popup, document.body)}
    </div>
  )
}
