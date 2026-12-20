import type { ReactNode } from 'react'
import { Checkbox } from '@/components/ui/checkbox'
import { Skeleton } from '@/components/ui/skeleton'
import { cn } from '@/lib/utils'

/** One record as a card. The parent builds these from the list's rows, columns and status. */
export interface RecordCardModel {
  name: string
  title: string
  initials: string
  facts: ReactNode[]
  amount?: ReactNode
  badge?: ReactNode
}

export interface RecordCardGridProps {
  cards: RecordCardModel[]
  selected: ReadonlySet<string>
  openName: string | null
  /** The keyboard row: the card ↑ and ↓ move to, and Space and Enter act on. */
  focusedIndex: number
  onOpen: (name: string) => void
  onToggle: (name: string, checked: boolean) => void
  onFocusCard: (index: number) => void
}

/**
 * The Cards view: the same records as the grid, one card each. Title, two facts, status badge and amount;
 * the title opens the record (its link covers the whole card), the checkbox selects. Phones show one column.
 */
export function RecordCardGrid({ cards, selected, openName, focusedIndex, onOpen, onToggle, onFocusCard }: RecordCardGridProps) {
  // The checkbox is drawn only on hover, focus, or while any card is selected; its space is always reserved.
  const anySelected = selected.size > 0
  return (
    <div role="list" aria-label="Records" className="grid grid-cols-[repeat(auto-fill,minmax(230px,1fr))] gap-3 @max-[760px]/ws:grid-cols-1">
      {cards.map((card, index) => {
        const isSelected = selected.has(card.name)
        const checkboxShown = anySelected || isSelected
        return (
          <div
            key={card.name}
            role="listitem"
            className={cn(
              'relative flex flex-col gap-2.5 rounded-ws-card border border-ws-line bg-ws-paper p-3.5 text-ws-ink focus-within:[&_[data-card-check]]:opacity-100 hover:[&_[data-card-check]]:opacity-100',
              isSelected ? 'bg-ws-sel' : openName === card.name ? 'bg-ws-focus-row' : '',
              index === focusedIndex && 'shadow-[inset_3px_0_0_var(--ws-accent)]',
            )}
          >
            <div className="flex items-center gap-2.5">
              <span aria-hidden="true" className="grid size-9 shrink-0 place-items-center rounded-[10px] bg-ws-surface-2 text-[13px] font-bold">{card.initials}</span>
              <span className="min-w-0 flex-1">
                <button
                  type="button"
                  data-record-row={index}
                  onClick={() => onOpen(card.name)}
                  onFocus={() => onFocusCard(index)}
                  onKeyDown={(event) => {
                    // Space selects, as on a table row; the checkbox keeps its own Space.
                    if (event.key !== ' ') return
                    event.preventDefault()
                    onToggle(card.name, !isSelected)
                  }}
                  className="block w-full truncate text-left text-[15px] leading-[18px] font-bold outline-none after:absolute after:inset-0 after:content-[''] focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-ws-accent"
                >
                  {card.title}
                </button>
                {card.facts.length > 0 && (
                  <span className="block truncate text-[13px] leading-[18px] text-ws-ink-3">
                    {card.facts.map((fact, factIndex) => <span key={factIndex}>{factIndex > 0 && ', '}{fact}</span>)}
                  </span>
                )}
              </span>
              <span
                data-card-check
                className={cn(
                  'grid shrink-0 place-items-center transition-opacity duration-[120ms] ease-[cubic-bezier(.23,1,.32,1)] motion-reduce:transition-none touch:opacity-100',
                  checkboxShown ? 'opacity-100' : 'opacity-0',
                )}
              >
                <Checkbox
                  className="relative"
                  aria-label={`Select ${card.title}`}
                  checked={isSelected}
                  onChange={(event) => onToggle(card.name, event.target.checked)}
                  size="md"
                />
              </span>
            </div>
            <div className="flex h-[22px] items-center gap-2">
              {card.badge}
              <span className="flex-1" />
              {card.amount != null && <span className="font-bold tabular-nums">{card.amount}</span>}
            </div>
          </div>
        )
      })}
    </div>
  )
}

/** Card-shaped placeholders for a first load. The bars appear after 300 ms, so a fast load never flashes them. */
export function RecordCardsSkeleton({ label, count = 8 }: { label: string; count?: number }) {
  return (
    <div role="status" aria-label={`Loading ${label}…`} className="grid grid-cols-[repeat(auto-fill,minmax(230px,1fr))] gap-3 animate-[ws-skel-show_1ms_linear_300ms_both] @max-[760px]/ws:grid-cols-1">
      {Array.from({ length: count }, (_, index) => (
        <div key={index} className="flex flex-col gap-2.5 rounded-ws-card border border-ws-line bg-ws-paper p-3.5">
          <div className="flex items-center gap-2.5">
            <Skeleton className="size-9 shrink-0" />
            <span className="min-w-0 flex-1 space-y-2">
              <Skeleton className="h-3.5 w-2/3" />
              <Skeleton className="h-3 w-4/5" />
            </span>
          </div>
          <Skeleton className="h-3 w-1/3" />
        </div>
      ))}
    </div>
  )
}
