// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { AgentGlyph, AgentStatus } from './AgentStatus'
import { agentStateLabel, finalAgentStates, type AgentState } from './agent-state'

const states: AgentState[] = ['thinking', 'reading', 'planning', 'waiting', 'running', 'writing', 'done', 'error', 'event', 'handed', 'queued']

afterEach(cleanup)

describe('AgentGlyph per state', () => {
  it.each([
    { state: 'thinking', motion: 'ag-think', colour: 'text-ws-accent', word: 'Thinking…' },
    { state: 'reading', motion: 'ag-read', colour: 'text-ws-accent', word: 'Reading sources' },
    { state: 'planning', motion: 'ag-plan', colour: 'text-ws-accent', word: 'Planning' },
    { state: 'waiting', motion: 'ag-wait', colour: 'text-ws-amber-ink', word: 'Waiting for your approval' },
    { state: 'running', motion: 'ag-run', colour: 'text-ws-accent', word: 'Running' },
    { state: 'writing', motion: 'ag-write', colour: 'text-ws-accent', word: 'Writing an answer' },
    { state: 'done', motion: 'ag-done', colour: 'text-ws-success-ink', word: 'Done' },
    { state: 'error', motion: 'ag-err', colour: 'text-ws-red', word: 'Something went wrong' },
    { state: 'event', motion: 'ag-event', colour: 'text-ws-accent', word: 'New update' },
    { state: 'handed', motion: 'none', colour: 'text-ws-slate', word: 'Handed back to you' },
    { state: 'queued', motion: 'ag-queue', colour: 'text-ws-amber-ink', word: 'Waiting for connection' },
  ] as const)('$state has its drawing, colour token, announced words and motion', ({ state, motion, colour, word }) => {
    const { container } = render(<AgentGlyph state={state} />)
    const svg = container.querySelector('svg')
    expect(svg).not.toBeNull()
    expect(svg?.getAttribute('role')).toBe('img')
    expect(svg?.getAttribute('aria-label')).toBe(word)
    expect(svg?.getAttribute('data-state')).toBe(state)
    expect(svg?.getAttribute('data-motion')).toBe(motion)
    expect(svg?.classList.contains(colour)).toBe(true)
    expect(svg?.getAttribute('stroke')).toBe('currentColor')
    expect(svg?.querySelector(`.${motion}`) ?? (motion === 'none' ? svg?.querySelector('g') : null)).not.toBeNull()
  })

  it.each(states.map((state) => ({ state })))('$state uses the default words when no label is given', ({ state }) => {
    expect(agentStateLabel[state].length).toBeGreaterThan(0)
    render(<AgentGlyph state={state} />)
    expect(screen.getByRole('img', { name: agentStateLabel[state] })).toBeTruthy()
  })

  it.each([40, 28, 20, 16] as const)('renders at %i px', (size) => {
    const { container } = render(<AgentGlyph state="done" size={size} />)
    expect(container.querySelector('svg')?.getAttribute('width')).toBe(String(size))
    expect(container.querySelector('svg')?.getAttribute('height')).toBe(String(size))
  })

  it('uses a caller label for a run that knows more (step count)', () => {
    render(<AgentGlyph state="running" label="Running step 2 of 3" />)
    expect(screen.getByRole('img', { name: 'Running step 2 of 3' })).toBeTruthy()
  })

  it.each(finalAgentStates.map((state) => ({ state })))('$state is final and never animates after arrival', ({ state }) => {
    const { container } = render(<AgentGlyph state={state} />)
    expect(container.querySelector('svg')?.getAttribute('data-final')).toBe('true')
    if (state === 'handed') expect(container.querySelector('svg')?.getAttribute('data-motion')).toBe('none')
  })

  it('active states are not final', () => {
    const { container } = render(<AgentGlyph state="thinking" />)
    expect(container.querySelector('svg')?.hasAttribute('data-final')).toBe(false)
  })
})

const agentStatusCss = readFileSync(join(__dirname, 'agent-status.css'), 'utf8')

describe('motion rules in the stylesheet', () => {
  it('keeps each one-shot final animation to a single iteration', () => {
    expect(agentStatusCss).toMatch(/\.ag-done \.ring \{[^}]*ag-ring 1s ease-out 1 both/)
    expect(agentStatusCss).toMatch(/\.ag-err \.tri \{[^}]*ag-shake \.9s ease-in-out 1 both/)
  })

  it('event ripple stops after three loops', () => {
    expect(agentStatusCss).toMatch(/\.ag-event \.rip \{[^}]*ag-ripple 1\.6s ease-out 3 both/)
  })

  it('reduced motion shows the final frame with no animation', () => {
    expect(agentStatusCss).toMatch(/@media \(prefers-reduced-motion: reduce\)\s*\{\s*\.ag, \.ag \*\s*\{[^}]*animation: none !important/)
  })
})

describe('AgentStatus words', () => {
  it.each(states.map((state) => ({ state })))('$state shows its words next to a hidden glyph', ({ state }) => {
    const { container } = render(<AgentStatus state={state} />)
    expect(screen.getByText(agentStateLabel[state])).toBeTruthy()
    expect(container.querySelector('svg')?.getAttribute('aria-hidden')).toBe('true')
    expect(container.querySelector('svg')?.hasAttribute('role')).toBe(false)
  })

  it('takes visible text in place of the default words', () => {
    render(<AgentStatus state="planning" text="Planning 3 steps" />)
    expect(screen.getByText('Planning 3 steps')).toBeTruthy()
  })
})
