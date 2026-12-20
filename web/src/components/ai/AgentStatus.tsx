import type { ReactNode } from 'react'
import { cn } from '@/lib/utils'
import { agentStateLabel, finalAgentStates, type AgentState } from './agent-state'
import './agent-status.css'

export type { AgentState }
export type AgentGlyphSize = 40 | 28 | 20 | 16

// Colour comes from the state token (design: --accent working, --amber-ink waiting and queued, --success-ink done, --red error, --slate handed back).
const stateColour: Record<AgentState, string> = {
  thinking: 'text-ws-accent',
  reading: 'text-ws-accent',
  planning: 'text-ws-accent',
  running: 'text-ws-accent',
  writing: 'text-ws-accent',
  event: 'text-ws-accent',
  waiting: 'text-ws-amber-ink',
  queued: 'text-ws-amber-ink',
  done: 'text-ws-success-ink',
  error: 'text-ws-red',
  handed: 'text-ws-slate',
}

// The animated group per state. Handed back is final, so it has no motion class.
const motionClass: Record<AgentState, string | undefined> = {
  thinking: 'ag-think',
  reading: 'ag-read',
  planning: 'ag-plan',
  waiting: 'ag-wait',
  running: 'ag-run',
  writing: 'ag-write',
  done: 'ag-done',
  error: 'ag-err',
  event: 'ag-event',
  handed: undefined,
  queued: 'ag-queue',
}

export interface AgentGlyphProps {
  state: AgentState
  size?: AgentGlyphSize
  /** What a screen reader announces. Defaults to the state's words. */
  label?: string
  /** Set when visible words sit next to the glyph; the glyph is then hidden from assistive tech. */
  decorative?: boolean
  className?: string
}

// One 32-unit drawing per state, drawn with currentColor. Copied from the design's DS-Agentic board.
function glyphBody(state: AgentState): ReactNode {
  switch (state) {
    case 'thinking':
      return (
        <g className="ag-think" fill="currentColor" stroke="none">
          <circle cx="9" cy="16" r="2.6" />
          <circle cx="16" cy="16" r="2.6" />
          <circle cx="23" cy="16" r="2.6" />
        </g>
      )
    case 'reading':
      return (
        <g className="ag-read">
          <rect x="5" y="5" width="16" height="21" rx="2.5" strokeWidth={1.8} />
          <path d="M9 11h8M9 15h8M9 19h5" strokeWidth={1.6} opacity={0.6} />
          <g className="lens">
            <circle cx="21" cy="20" r="4.5" />
            <path d="M24.5 23.5L28 27" />
          </g>
        </g>
      )
    case 'planning':
      return (
        <g className="ag-plan">
          <path className="ln" d="M13 9h13" />
          <path className="ln" d="M13 16h13" />
          <path className="ln" d="M13 23h9" />
          <rect className="bx" x="5" y="6.5" width="5" height="5" rx="1.2" strokeWidth={1.6} />
          <rect className="bx" x="5" y="13.5" width="5" height="5" rx="1.2" strokeWidth={1.6} />
          <rect className="bx" x="5" y="20.5" width="5" height="5" rx="1.2" strokeWidth={1.6} />
        </g>
      )
    case 'waiting':
      return (
        <g className="ag-wait">
          <circle className="halo" cx="16" cy="16" r="12" />
          <circle className="halo2" cx="16" cy="16" r="12" />
          <circle cx="16" cy="13" r="3.5" />
          <path d="M9.5 24c1.4-3.2 3.8-4.8 6.5-4.8s5.1 1.6 6.5 4.8" />
        </g>
      )
    case 'running':
      return (
        <g className="ag-run">
          <circle cx="16" cy="16" r="11" strokeWidth={2} opacity={0.2} />
          <path className="arc" d="M16 5a11 11 0 0 1 11 11" />
          <circle className="core" cx="16" cy="16" r="3.2" fill="currentColor" stroke="none" />
        </g>
      )
    case 'writing':
      return (
        <g className="ag-write" strokeWidth={2.2}>
          <path className="w1" d="M5 9h22" />
          <path className="w2" d="M5 16h18" />
          <path className="w3" d="M5 23h10" />
          <path className="caret" d="M19 20v6" strokeWidth={2} />
        </g>
      )
    case 'done':
      return (
        <g className="ag-done">
          <circle className="ring" cx="16" cy="16" r="12" />
          <path className="tick" d="M11 16.5l3.5 3.5 6.5-7" />
        </g>
      )
    case 'error':
      return (
        <g className="ag-err">
          <path className="tri" d="M16 5l12 21H4z" />
          <path d="M16 13v5M16 21.5h.01" strokeWidth={2.4} />
        </g>
      )
    case 'event':
      return (
        <g className="ag-event">
          <circle className="rip" cx="16" cy="16" r="9" />
          <circle className="rip2" cx="16" cy="16" r="9" />
          <circle className="dot" cx="16" cy="16" r="4" fill="currentColor" stroke="none" />
        </g>
      )
    case 'handed':
      return (
        <g>
          <circle cx="16" cy="16" r="12" opacity={0.35} />
          <path d="M13 11v10M19 11v10" strokeWidth={2.6} />
        </g>
      )
    case 'queued':
      return (
        <g className="ag-queue">
          <path d="M9 22h14a5 5 0 0 0 .6-10A7 7 0 0 0 10 13.5 4.3 4.3 0 0 0 9 22z" />
          <path className="path" d="M4 27h24" strokeWidth={1.8} />
        </g>
      )
  }
}

/** The glyph alone. Use AgentStatus when words sit next to it. */
export function AgentGlyph({ state, size = 20, label, decorative = false, className }: AgentGlyphProps) {
  const name = label ?? agentStateLabel[state]
  const a11y = decorative ? { 'aria-hidden': true } : { role: 'img' as const, 'aria-label': name }
  return (
    <svg
      className={cn('ag', stateColour[state], className)}
      width={size}
      height={size}
      viewBox="0 0 32 32"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      data-state={state}
      data-final={finalAgentStates.includes(state) || undefined}
      data-motion={motionClass[state] ?? 'none'}
      {...a11y}
    >
      {glyphBody(state)}
    </svg>
  )
}

export interface AgentStatusProps {
  state: AgentState
  size?: AgentGlyphSize
  /** Visible words. Defaults to the state's words. Always shown: a glyph never appears alone. */
  text?: ReactNode
  className?: string
}

/** Glyph plus visible words, the form used in headers, step lists and the activity log. The words are what a screen reader reads. */
export function AgentStatus({ state, size = 20, text, className }: AgentStatusProps) {
  return (
    <span className={cn('inline-flex items-center gap-2 text-sm font-medium text-ws-ink', className)} data-testid="agent-status">
      <AgentGlyph state={state} size={size} decorative />
      <span>{text ?? agentStateLabel[state]}</span>
    </span>
  )
}
