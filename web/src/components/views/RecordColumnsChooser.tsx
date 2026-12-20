import { useRef, useState, type PointerEvent as ReactPointerEvent } from 'react'
import { Popover } from '@/components/ui/popover'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { DesignIcon } from '@/components/ui/design-icon'
import { IconButton } from '@/components/ui/icon-button'
import { cn } from '@/lib/utils'
import { reorderColumns, type ColumnsState } from './record-columns'

// The list's column chooser: a Popover with one row per column. Each row ticks the column (the title
// column is fixed, with no checkbox), moves it with a drag handle (pointer) or the up and down buttons
// (keyboard). Changes apply at once; Reset restores every column. The choice is stored per list.

export interface RecordColumnsChooserProps {
  /** Every list column in the user's order, hidden ones included. */
  columns: string[]
  /** Columns the user has hidden. */
  hidden: string[]
  /** The title column: always shown, always first, no checkbox. */
  titleField: string
  labelOf: (column: string) => string
  onChange: (state: ColumnsState) => void
  /** Columns shown in the table, for the trigger's count. */
  shownCount: number
}

interface DragState {
  from: number
  over: number
}

export function RecordColumnsChooser({ columns, hidden, titleField, labelOf, onChange, shownCount }: RecordColumnsChooserProps) {
  const [open, setOpen] = useState(false)
  const [drag, setDrag] = useState<DragState | null>(null)
  const rows = useRef<Array<HTMLLIElement | null>>([])
  const floor = columns[0] === titleField ? 1 : 0
  const set = (order: string[], nextHidden: string[] = hidden) => onChange({ hidden: nextHidden, order })

  // The row the pointer is over: the first row whose midpoint is still below the pointer.
  const rowAt = (clientY: number) => {
    let index = columns.length - 1
    for (let i = floor; i < columns.length; i += 1) {
      const rect = rows.current[i]?.getBoundingClientRect()
      if (rect && clientY < rect.top + rect.height / 2) {
        index = i
        break
      }
    }
    return Math.max(index, floor)
  }

  const startDrag = (event: ReactPointerEvent<HTMLSpanElement>, index: number) => {
    if (index < floor) return
    event.currentTarget.setPointerCapture?.(event.pointerId)
    setDrag({ from: index, over: index })
  }

  const moveDrag = (event: ReactPointerEvent<HTMLSpanElement>) => {
    if (!drag) return
    const over = rowAt(event.clientY)
    if (over !== drag.over) setDrag({ ...drag, over })
  }

  const endDrag = () => {
    if (!drag) return
    const next = reorderColumns(columns, drag.from, drag.over, titleField)
    setDrag(null)
    if (next !== columns) set(next)
  }

  const toggle = (column: string, shown: boolean) => onChange({
    hidden: shown ? hidden.filter((item) => item !== column) : [...hidden, column],
    order: columns,
  })

  const move = (index: number, delta: number) => set(reorderColumns(columns, index, index + delta, titleField))

  return (
    <Popover
      open={open}
      onOpenChange={setOpen}
      label="Columns"
      width={300}
      sheet
      title={<><span className="max-tablet:hidden">Columns</span><span className="hidden max-tablet:inline">Show on each card</span></>}
      titleAction={<Button type="button" variant="ghost" size="sm" className="min-h-7 text-[13px]" onClick={() => onChange({ hidden: [], order: [] })}>Reset</Button>}
      footer={<Button type="button" className="w-full max-tablet:min-h-12" onClick={() => setOpen(false)}>Done</Button>}
      trigger={
        <Button type="button" variant="ghost" size="sm" aria-label="Columns: choose what each row shows" title="Choose columns" className={cn('min-h-9 gap-2 border font-medium text-ws-ink-2 @max-[760px]/ws:size-11 @max-[760px]/ws:min-h-11 @max-[760px]/ws:flex-[0_0_44px] @max-[760px]/ws:justify-center @max-[760px]/ws:p-0', open || hidden.length > 0 ? 'border-ws-accent bg-ws-sel' : 'border-transparent')} onClick={() => setOpen((current) => !current)}>
          <DesignIcon name="columns" size={16} />
          <span className="@max-[760px]/ws:hidden">Columns</span>
          <span className="text-ws-ink-3 @max-[760px]/ws:hidden">{`${shownCount} of ${columns.length}`}</span>
        </Button>
      }
    >
      <ul className="m-0 flex list-none flex-col gap-0.5 p-0" aria-label="Columns in order">
        {columns.map((column, index) => {
          const fixed = column === titleField
          const label = labelOf(column)
          const dropHere = drag !== null && drag.over === index && drag.from !== index
          return (
            <li
              key={column}
              ref={(element) => { rows.current[index] = element }}
              data-column={column}
              className={cn('flex min-h-9 items-center gap-2 rounded-lg px-1.5', dropHere && 'border-t-2 border-ws-accent', drag?.from === index && 'bg-ws-sel')}
            >
              <span
                aria-hidden="true"
                onPointerDown={(event) => startDrag(event, index)}
                onPointerMove={moveDrag}
                onPointerUp={endDrag}
                onPointerCancel={() => setDrag(null)}
                className={cn('grid place-items-center text-ws-ink-3 touch-none', fixed ? 'opacity-40' : 'cursor-grab')}
              >
                <DesignIcon name="grip" size={16} />
              </span>
              <div className="flex min-w-0 flex-1 items-center gap-2 text-sm">
                {fixed ? (
                  <>
                    <span className="truncate">{label}</span>
                    <span className="text-[11px] text-ws-ink-3">Always shown</span>
                  </>
                ) : (
                  <Checkbox checked={!hidden.includes(column)} onChange={(event) => toggle(column, event.target.checked)}>{label}</Checkbox>
                )}
              </div>
              <IconButton label={`Move ${label} up`} icon={<DesignIcon name="chevronDown" size={14} className="rotate-180" />} iconSize={14} disabled={fixed || index - 1 < floor} onClick={() => move(index, -1)} className="size-7 rounded-md" />
              <IconButton label={`Move ${label} down`} icon={<DesignIcon name="chevronDown" size={14} />} iconSize={14} disabled={fixed || index === columns.length - 1} onClick={() => move(index, 1)} className="size-7 rounded-md" />
            </li>
          )
        })}
      </ul>
      <p className="mx-1.5 mb-0.5 mt-1.5 text-xs text-ws-ink-3">
        <span className="max-tablet:hidden">Drag, or use the arrows. Remembered for you on this list.</span>
        <span className="hidden max-tablet:inline">Cards show the name, the first 2 details you tick and the amount. Remembered for you on this list.</span>
        {/* TODO(design-data): remembered per person across devices; today the choice is stored on this device only. */}
      </p>
    </Popover>
  )
}
