import { useState, type KeyboardEvent } from 'react'
import { DesignIcon } from './design-icon'
import { Input } from './input'
import { cn } from '@/lib/utils'
import { filterEntries, flatChoices, SEARCH_THRESHOLD, typeAheadIndex, type Choice, type Entry } from './select-model'

export interface SelectListProps {
  entries: readonly Entry[]
  /** The chosen value; its row carries the tick and aria-selected. */
  value: string
  listId: string
  /** The element that names the list: the box. */
  labelledBy: string
  /** Phone sheet: 48 px rows and 16 px text. Desktop: 36 px rows. */
  roomy: boolean
  onPick: (value: string) => void
  /** Closes the list. restoreFocus returns focus to the box; Tab leaves focus where the browser sends it. */
  onDismiss: (restoreFocus: boolean) => void
}

// The options of a SelectField: a search field above ten choices, groups as small headings, one button per choice.
// The Popover puts focus on the first control when it opens. Arrows move focus between the enabled options (Home and End
// jump, letters type ahead), Enter and Space pick, Escape closes. Disabled choices are skipped: a disabled button cannot
// take focus.
export function SelectList({ entries, value, listId, labelledBy, roomy, onPick, onDismiss }: Readonly<SelectListProps>) {
  const [search, setSearch] = useState('')
  const searchable = flatChoices(entries).length > SEARCH_THRESHOLD
  const shown = filterEntries(entries, search)
  const shownChoices = flatChoices(shown)

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key === 'Escape') {
      event.preventDefault()
      onDismiss(true)
    } else if (event.key === 'Tab') {
      onDismiss(false)
    } else {
      moveFocus(event, searchable)
    }
  }

  return (
    <div onKeyDown={onKeyDown} role="presentation" className="flex min-h-0 flex-col gap-1">
      {searchable && (
        <Input
          search
          type="search"
          aria-label="Search options"
          aria-controls={listId}
          autoComplete="off"
          placeholder="Search"
          value={search}
          onChange={(event) => { setSearch(event.target.value) }}
          onKeyDown={(event) => {
            if (event.key !== 'Enter') return
            event.preventDefault()
            const first = shownChoices.find((choice) => !choice.disabled)
            if (first) onPick(first.value)
          }}
        />
      )}
      <div id={listId} role="listbox" aria-labelledby={labelledBy} className={cn('flex flex-col gap-0.5 overflow-y-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden', roomy ? 'max-h-[60vh]' : 'max-h-[320px]')}>
        {shown.map((entry) => (entry.kind === 'group' ? (
          <div key={`group-${entry.label}`} role="group" aria-label={entry.label} className="flex flex-col gap-0.5">
            <span aria-hidden="true" className="px-2.5 pt-2 pb-1 text-xs font-semibold text-ws-ink-3">{entry.label}</span>
            {entry.choices.map((choice) => <Row key={choice.value} choice={choice} selected={choice.value === value} roomy={roomy} onPick={onPick} />)}
          </div>
        ) : (
          <Row key={entry.choice.value} choice={entry.choice} selected={entry.choice.value === value} roomy={roomy} onPick={onPick} />
        )))}
        {shownChoices.length === 0 && <p role="status" className="px-2.5 py-3 text-sm text-ws-ink-3">No match</p>}
      </div>
    </div>
  )
}

function optionsIn(root: HTMLElement): HTMLElement[] {
  return Array.from(root.querySelectorAll<HTMLElement>('[role="option"]:not(:disabled)'))
}

// Where the arrow, Home and End keys move among the rows, or null when the key moves nothing.
function rowFor(key: string, at: number, count: number): number | null {
  if (count === 0) return null
  if (key === 'ArrowDown') return Math.min(at + 1, count - 1)
  if (key === 'ArrowUp') return Math.max(at - 1, 0)
  if (key === 'Home') return 0
  if (key === 'End') return count - 1
  return null
}

// Keys inside the list: moves focus between rows, back up to the search field, or types ahead to a row.
function moveFocus(event: KeyboardEvent<HTMLDivElement>, searchable: boolean) {
  const root = event.currentTarget
  const rows = optionsIn(root)
  const at = rows.findIndex((row) => row === document.activeElement)
  if (document.activeElement?.getAttribute('type') === 'search' && event.key !== 'ArrowDown') return
  if (event.key === 'ArrowUp' && at <= 0 && searchable) {
    event.preventDefault()
    root.querySelector<HTMLElement>('input[type="search"]')?.focus()
    return
  }
  const next = rowFor(event.key, at, rows.length)
  if (next !== null) {
    event.preventDefault()
    rows[next]?.focus()
    return
  }
  typeAhead(event, rows, at)
}

// A letter typed while a row has focus moves focus to the next row that starts with the letters typed.
function typeAhead(event: KeyboardEvent<HTMLDivElement>, rows: readonly HTMLElement[], at: number) {
  if (event.key.length !== 1 || event.metaKey || event.ctrlKey || at === -1) return
  const choices: Choice[] = rows.map((row) => ({ value: '', label: row.textContent, disabled: false }))
  const index = typeAheadIndex(choices, event.key, at)
  if (index !== -1) rows[index]?.focus()
}

function Row({ choice, selected, roomy, onPick }: Readonly<{ choice: Choice; selected: boolean; roomy: boolean; onPick: (value: string) => void }>) {
  return (
    <button
      type="button"
      role="option"
      aria-selected={selected}
      disabled={choice.disabled}
      onClick={() => { onPick(choice.value) }}
      className={cn(
        'flex w-full min-w-0 items-center gap-2 rounded-[8px] px-2.5 text-left text-ws-ink outline-none hover:bg-ws-surface-2 focus-visible:bg-ws-surface-2 focus-visible:shadow-[inset_0_0_0_2px_var(--ws-accent)] disabled:cursor-not-allowed disabled:text-ws-ink-3 disabled:opacity-60',
        roomy ? 'min-h-12 py-2 text-base' : 'min-h-9 py-1.5 text-sm',
        selected && 'bg-ws-info-tint font-semibold',
      )}
    >
      <span className="min-w-0 flex-1 break-words">{choice.label}</span>
      {selected && <DesignIcon name="check" size={16} className="shrink-0 text-ws-accent" />}
    </button>
  )
}
