import { useEffect, useRef, useState, type DragEvent, type KeyboardEvent, type MouseEvent, type ReactNode } from 'react'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { DesignIcon } from '@/components/ui/design-icon'
import { Popover } from '@/components/ui/popover'
import { SegmentedControl } from '@/components/ui/segmented'
import { toast } from '@/components/ui/toast'
import { avatarInitials } from '@/components/ui/avatar-model'
import { moveRecordStatus, statusActionBetween } from '@/lib/api/status-actions'
import { statusTone } from '@/lib/status-tone'
import { cn } from '@/lib/utils'
import type { Field, Workflow, WorkflowState } from '@/types/undakit'
import { recordNoun, recordTypePlural } from './record-type-label'
import {
  boardBlockedReason,
  boardDotClass,
  boardLaneFields,
  boardLanes,
  boardMoveTargets,
  boardOverLimit,
  boardRefusal,
} from './record-board'

type Row = Record<string, unknown>

export interface RecordBoardProps {
  doctype: string
  workflow: Workflow
  fields: readonly Field[]
  rows: Row[]
  titleOf: (row: Row) => string
  /** The two facts under the title, in chooser order. */
  facts: readonly string[]
  amountField?: string
  displayValue: (row: Row, column: string) => ReactNode
  canEdit: boolean
  roles: readonly string[] | undefined
  /** Column limits by status. Only columns with a limit show one; none means no limits. TODO(design-data): a limit per workflow state in config. */
  limits?: Readonly<Record<string, number>>
  onOpen: (name: string) => void
  /** Called after a move or its undo, so the list reloads. */
  onChanged: () => void
}

interface Pick {
  name: string
  to: string
}

interface Drag {
  name: string
  from: string
  targets: readonly string[]
}

const columnWidth = 'min-w-[200px] flex-[1_1_0] @max-[760px]/ws:min-w-[86%] @max-[760px]/ws:snap-center'
const collapsedWidth = 'w-11 flex-[0_0_44px]'

/**
 * The Board view: one column per workflow status, in workflow order. A card moves only along the
 * record's own workflow transitions, by drag, by the card's Move to menu, or by keyboard
 * (Space picks up, arrows move, Enter drops, Esc cancels). Every move saves through the record API
 * and offers Undo.
 */
export function RecordBoard(props: RecordBoardProps) {
  const { doctype, workflow, fields, rows, titleOf, facts, amountField, displayValue, canEdit, roles, limits, onOpen, onChanged } = props
  const stateField = workflow.state_field || 'status'
  const states = workflow.states
  const laneFields = boardLaneFields(fields, stateField)
  const ownerField = fields.find((field) => field.fieldtype === 'User' && !field.hidden)?.fieldname
  const statusLabel = (fields.find((field) => field.fieldname === stateField)?.label ?? stateField).toLowerCase()
  const [laneName, setLaneName] = useState<string>('none')
  const laneField = laneFields.find((field) => field.fieldname === laneName)
  const [limitsOn, setLimitsOn] = useState(true)
  const [collapsed, setCollapsed] = useState<ReadonlySet<string>>(() => new Set())
  const [pick, setPick] = useState<Pick | null>(null)
  const [drag, setDrag] = useState<Drag | null>(null)
  const [overState, setOverState] = useState<string | null>(null)
  const [live, setLive] = useState('')
  const [busy, setBusy] = useState(false)
  const [landed, setLanded] = useState<string | null>(null)
  const [shown, setShown] = useState<string | null>(null)
  const containerRef = useRef<HTMLDivElement | null>(null)
  const columnRefs = useRef(new Map<string, HTMLElement>())
  const focusAfterMove = useRef<string | null>(null)
  const laneKey = laneField ? laneField.fieldname : null
  const groups = laneKey ? boardLanes(rows, laneKey, `No ${laneField?.label.toLowerCase() ?? 'value'}`) : [{ key: '', label: '', rows }]

  // Focus follows a card that a move has just carried to another column; the card remounts there.
  useEffect(() => {
    const name = focusAfterMove.current
    if (!name) return
    const card = Array.from(containerRef.current?.querySelectorAll<HTMLElement>('[data-board-card]') ?? []).find((element) => element.dataset.boardCard === name)
    if (!card) return
    focusAfterMove.current = null
    card.focus()
  })

  const targetsOf = (row: Row) => boardMoveTargets(workflow, String(row[stateField]), roles)
  const undo = async (name: string, current: string, from: string) => {
    try {
      await moveRecordStatus({ doctype, name, workflow, from: current, to: from })
      onChanged()
      toast.show({ message: `${name} moved back to ${from}.` })
    } catch (error) {
      toast.show({ message: error instanceof Error ? error.message : 'Could not undo the move.' })
    }
  }
  const move = async (row: Row, to: string) => {
    const name = String(row.name)
    const from = String(row[stateField])
    if (busy || to === from) return
    setBusy(true)
    setPick(null)
    try {
      await moveRecordStatus({ doctype, name, workflow, from, to })
      onChanged()
      const title = titleOf(row)
      setLanded(name)
      focusAfterMove.current = name
      setLive(`${title} moved to ${to}.`)
      // Undo is offered only when an action leads back to the status it left.
      const back = statusActionBetween(workflow, to, from) ? () => void undo(name, to, from) : undefined
      toast.show({ message: `${title} moved to ${to}.`, undo: back })
    } catch (error) {
      setLive(error instanceof Error ? error.message : 'Could not move this record.')
      toast.show({ message: error instanceof Error ? error.message : 'Could not move this record.' })
    } finally {
      setBusy(false)
    }
  }

  const onCardKey = (event: KeyboardEvent<HTMLDivElement>, row: Row) => {
    if (!canEdit) return
    const name = String(row.name)
    const from = String(row[stateField])
    const title = titleOf(row)
    if (!pick || pick.name !== name) {
      if (event.key !== ' ' && event.key !== 'Enter') return
      event.preventDefault()
      setLanded(null)
      setPick({ name, to: from })
      setLive(`${title} picked up in ${from}. Arrow keys move it, Enter drops, Esc cancels.`)
      return
    }
    event.preventDefault()
    const targets = targetsOf(row)
    if (event.key === 'Escape') {
      setPick(null)
      setLive('Move cancelled.')
    } else if (event.key === 'Enter' || event.key === ' ') {
      if (pick.to === from) {
        setPick(null)
        setLive(`${title} stays in ${from}.`)
      } else if (targets.includes(pick.to)) {
        void move(row, pick.to)
      } else {
        setLive(boardRefusal(from, pick.to, targets))
      }
    } else if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
      const index = states.findIndex((state) => state.state === pick.to)
      const next = states[Math.min(states.length - 1, Math.max(0, index + (event.key === 'ArrowRight' ? 1 : -1)))]
      if (!next) return
      setPick({ name, to: next.state })
      setLive(next.state === from || targets.includes(next.state) ? `${next.state}. Enter drops.` : boardRefusal(from, next.state, targets))
    }
  }

  const onDragStart = (event: DragEvent<HTMLDivElement>, row: Row) => {
    if (!canEdit) return
    try {
      event.dataTransfer.setData('text/plain', String(row.name))
    } catch {
      // Some browsers refuse custom drag data; the drag still works from state.
    }
    setDrag({ name: String(row.name), from: String(row[stateField]), targets: targetsOf(row) })
  }
  const dragEnd = () => {
    setDrag(null)
    setOverState(null)
  }
  const allowsDrop = (state: string) => drag !== null && (state === drag.from || drag.targets.includes(state))
  const columnOver = (event: DragEvent<HTMLElement>, state: string) => {
    if (!allowsDrop(state)) return
    event.preventDefault()
    if (overState !== state) setOverState(state)
  }
  const columnDrop = (event: DragEvent<HTMLElement>, state: string) => {
    event.preventDefault()
    const dragged = drag
    dragEnd()
    if (!dragged || state === dragged.from || !dragged.targets.includes(state)) return
    const row = rows.find((candidate) => String(candidate.name) === dragged.name)
    if (row) void move(row, state)
  }

  const toggleCollapsed = (state: string) => setCollapsed((current) => {
    const next = new Set(current)
    if (next.has(state)) next.delete(state)
    else next.add(state)
    return next
  })
  const showLimits = limits !== undefined && Object.keys(limits).length > 0 && limitsOn
  const noun = (count: number) => recordNoun(doctype, count)
  const laneTotal = (laneRows: Row[]): ReactNode => displayValue({ [amountField ?? '']: laneRows.reduce((sum, row) => sum + Number(row[amountField ?? ''] || 0), 0) }, amountField ?? '')

  const renderCard = (row: Row) => {
    const name = String(row.name)
    const title = titleOf(row)
    const picked = pick?.name === name
    const owner = ownerField ? String(row[ownerField] ?? '') : ''
    const [factOne, factTwo] = facts.map((column) => displayValue(row, column))
    const targets = targetsOf(row)
    return (
      <li key={name} className="list-none">
        <div
          data-board-card={name}
          role="group"
          aria-label={`${title}, ${String(row[stateField])}. ${canEdit ? 'Space to pick up.' : ''}`.trim()}
          tabIndex={0}
          draggable={canEdit}
          onDragStart={(event) => onDragStart(event, row)}
          onDragEnd={dragEnd}
          onKeyDown={(event) => onCardKey(event, row)}
          onClick={(event: MouseEvent<HTMLDivElement>) => {
            if (!(event.target instanceof Element) || event.target.closest('button')) return
            onOpen(name)
          }}
          className={cn(
            'group flex flex-col gap-1.5 rounded-[10px] border bg-ws-paper p-2.5 text-ws-ink outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ws-ink',
            picked ? 'border-ws-accent shadow-[0_10px_24px_var(--ws-shade-3)] -rotate-[1.5deg] scale-[1.02] motion-reduce:rotate-0 motion-reduce:scale-100' : 'border-ws-line',
            canEdit && 'cursor-grab',
            landed === name && 'animate-[ws-card-in_160ms_cubic-bezier(.23,1,.32,1)] motion-reduce:animate-none',
          )}
          style={{ transition: 'transform 120ms, box-shadow 120ms, opacity 120ms', opacity: drag?.name === name ? 0.4 : 1 }}
        >
          <div className="flex items-baseline gap-1.5 leading-[18px]">
            <span className="min-w-0 flex-1 truncate text-[13px] font-bold">{title}</span>
            {amountField && <span className="shrink-0 text-[13px] font-bold tabular-nums">{displayValue(row, amountField)}</span>}
          </div>
          {factOne != null && <span className="truncate text-[13px] leading-[18px] text-ws-ink-2">{factOne}</span>}
          <div className="flex h-[22px] items-center gap-1.5 text-[11px] text-ws-ink-3">
            {ownerField && <span aria-hidden="true" className="grid size-[18px] shrink-0 place-items-center rounded-full bg-ws-surface-2 text-[10px] font-bold text-ws-ink">{avatarInitials(owner)}</span>}
            <span className="min-w-0 flex-1 truncate">{factTwo}</span>
            {/* TODO(design-data): a right-aligned "late" alert, once config says which date makes a record late. */}
            {canEdit && <CardMenu title={title} targets={targets} onMove={(to) => void move(row, to)} onOpen={() => onOpen(name)} />}
          </div>
        </div>
      </li>
    )
  }

  const renderColumn = (state: WorkflowState, laneRows: Row[]) => {
    const label = state.state
    const open = !collapsed.has(label)
    const inColumn = rows.filter((row) => String(row[stateField]) === label)
    const laneCards = laneRows.filter((row) => String(row[stateField]) === label)
    const over = showLimits ? boardOverLimit(inColumn.length, limits?.[label]) : 0
    const active = overState === label && drag !== null
    const blocked = drag !== null && !allowsDrop(label)
    const tone = statusTone(label, { workflow })
    const dotClass = boardDotClass[tone]
    return (
      <section
        key={label}
        ref={(element) => {
          if (element) columnRefs.current.set(label, element)
          else columnRefs.current.delete(label)
        }}
        aria-label={`${label}, ${inColumn.length} ${noun(inColumn.length)}`}
        onDragOver={(event) => columnOver(event, label)}
        onDragLeave={() => { if (overState === label) setOverState(null) }}
        onDrop={(event) => columnDrop(event, label)}
        className={cn(
          'flex min-w-0 flex-col gap-2 rounded-xl bg-ws-surface-2 p-2 outline outline-2 -outline-offset-2 outline-dashed transition-[background-color,outline-color] duration-[120ms] ease-[cubic-bezier(.23,1,.32,1)] motion-reduce:transition-none',
          active ? 'bg-ws-sel outline-ws-accent' : 'outline-transparent',
          open ? columnWidth : collapsedWidth,
        )}
      >
        <header className={cn('flex items-center gap-1.5', !open && 'flex-col')} style={{ writingMode: open ? 'horizontal-tb' : 'vertical-rl' }}>
          <button
            type="button"
            aria-expanded={open}
            aria-label={`${open ? 'Collapse' : 'Expand'} ${label}`}
            onClick={() => toggleCollapsed(label)}
            className="grid size-[26px] shrink-0 place-items-center rounded-md text-ws-ink-3 hover:bg-ws-paper touch:size-11"
          >
            <DesignIcon name="chevronDown" size={14} className={cn('transition-transform duration-[120ms]', !open && '-rotate-90')} />
          </button>
          <span aria-hidden="true" className={cn('size-2 shrink-0 rounded-full', dotClass)} />
          <strong className="text-[13px]">{label}</strong>
          <span className={cn('text-xs font-bold tabular-nums', over > 0 ? 'text-ws-amber-ink' : 'text-ws-ink-3')}>
            {showLimits && limits?.[label] !== undefined ? `${inColumn.length} / ${limits[label]}` : laneCards.length}
          </span>
        </header>
        {open && over > 0 && <p role="status" className="rounded-lg bg-ws-amber-tint px-2 py-1.5 text-xs font-semibold text-ws-amber-ink">Over the limit of {limits?.[label]} by {over}.</p>}
        {open && blocked && drag && <p className="rounded-lg px-2 py-1 text-xs text-ws-ink-3">{boardBlockedReason(drag.from)}</p>}
        {open && (laneCards.length > 0 ? (
          <ul className="flex flex-col gap-1.5">{laneCards.map((row) => renderCard(row))}</ul>
        ) : (
          <p className="rounded-lg border border-dashed border-ws-line-control px-2 py-4 text-center text-[13px] text-ws-ink-3">Drop a record here</p>
        ))}
      </section>
    )
  }

  const title = `${recordTypePlural(doctype)} by ${statusLabel}`
  return (
    <div ref={containerRef} className="flex flex-col overflow-hidden rounded-ws-card border border-ws-line bg-ws-paper">
      <div className="flex flex-wrap items-center gap-2 border-b border-ws-line px-3.5 py-3 text-[13px] text-ws-ink-3">
        <h3 className="mr-auto text-base font-bold text-ws-ink">{title}</h3>
        {laneFields.length > 0 && (
          <>
            <span>Rows</span>
            <SegmentedControl
              label="Rows"
              options={[{ value: 'none', label: 'None' }, ...laneFields.map((field) => ({ value: field.fieldname, label: field.label }))]}
              value={laneField ? laneField.fieldname : 'none'}
              onChange={setLaneName}
            />
          </>
        )}
        {limits !== undefined && Object.keys(limits).length > 0 && (
          <label className="flex items-center gap-1.5 text-[13px] text-ws-ink">
            <Checkbox checked={limitsOn} onChange={(event) => setLimitsOn(event.target.checked)} size="md" />
            Column limits
          </label>
        )}
      </div>
      <div className="flex flex-col gap-3 p-3.5">
      <div role="tablist" aria-label="Columns" className="flex gap-1 overflow-x-auto @min-[761px]/ws:hidden">
        {states.map((state) => (
          <button
            key={state.state}
            type="button"
            role="tab"
            aria-selected={shown === state.state}
            onClick={() => {
              setShown(state.state)
              columnRefs.current.get(state.state)?.scrollIntoView?.({ behavior: 'smooth', inline: 'start', block: 'nearest' })
            }}
            className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-lg bg-ws-surface-2 px-3 text-[13px] font-semibold text-ws-ink touch:min-h-11"
          >
            {state.state}
            <span className="text-ws-ink-3 tabular-nums">{rows.filter((row) => String(row[stateField]) === state.state).length}</span>
          </button>
        ))}
      </div>
      {groups.map((group) => (
        <div key={group.key || 'all'} className="flex flex-col gap-2">
          {laneKey && <p className="text-[13px]"><strong>{group.label}</strong> <span className="text-ws-ink-3">{group.rows.length} {noun(group.rows.length)}{amountField ? `, ${laneTotal(group.rows)}` : ''}</span></p>}
          <div className="flex items-start gap-2.5 overflow-x-auto pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden @max-[760px]/ws:snap-x @max-[760px]/ws:snap-mandatory">
            {states.map((state) => renderColumn(state, group.rows))}
          </div>
        </div>
      ))}
      <p aria-live="polite" data-vh="">{live}</p>
      </div>
    </div>
  )
}

function CardMenu({ title, targets, onMove, onOpen }: { title: string; targets: readonly string[]; onMove: (to: string) => void; onOpen: () => void }) {
  const [open, setOpen] = useState(false)
  return (
    <Popover
      open={open}
      onOpenChange={setOpen}
      kind="menu"
      label={`Move ${title} to`}
      title={null}
      width={220}
      trigger={
        <Button type="button" variant="ghost" size="icon-sm" aria-expanded={open} className="size-6 opacity-0 transition-opacity duration-[120ms] group-focus-within:opacity-100 group-hover:opacity-100 aria-expanded:opacity-100 touch:size-11 touch:opacity-100" aria-label={`Move ${title} to…`} title="Move to…" onClick={() => setOpen((current) => !current)}>
          <DesignIcon name="move" size={14} />
        </Button>
      }
    >
      {targets.length === 0 && <p className="px-2.5 py-1.5 text-sm text-ws-ink-3">No moves from here.</p>}
      {targets.map((to) => (
        <button key={to} type="button" role="menuitem" className="flex w-full min-h-[34px] items-center rounded-md px-2.5 text-left text-sm text-ws-ink hover:bg-ws-surface-2" onClick={() => { setOpen(false); onMove(to) }}>
          {to}
        </button>
      ))}
      <button type="button" role="menuitem" className="flex w-full min-h-[34px] items-center rounded-md px-2.5 text-left text-sm text-ws-ink hover:bg-ws-surface-2" onClick={() => { setOpen(false); onOpen() }}>
        Open record
      </button>
    </Popover>
  )
}
