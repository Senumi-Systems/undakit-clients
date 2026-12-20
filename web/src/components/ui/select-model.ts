import { Children, Fragment, isValidElement, type ReactElement, type ReactNode } from 'react'

// The option model behind SelectField: what the children and the options prop say, filtered for the search field,
// and how the keyboard moves through the enabled choices. No DOM here, so it is tested as plain data.

/** Above this many choices the list gets a search field at its top. */
export const SEARCH_THRESHOLD = 10
/** Development hint: fewer choices than this suggest a segmented control or radio group. */
export const MIN_OPTIONS_HINT = 6

export interface Choice {
  value: string
  label: string
  disabled: boolean
}

export type Entry = { kind: 'choice'; choice: Choice } | { kind: 'group'; label: string; choices: Choice[] }

function text(node: ReactNode): string {
  if (node === null || node === undefined || typeof node === 'boolean') return ''
  if (typeof node === 'string' || typeof node === 'number') return String(node)
  if (Array.isArray(node)) return node.map(text).join('')
  if (isValidElement(node)) return text((node.props as { children?: ReactNode }).children)
  return ''
}

function choiceOf(element: ReactElement<{ value?: unknown; disabled?: boolean; children?: ReactNode }>): Choice {
  const label = text(element.props.children)
  const value = element.props.value === undefined || element.props.value === null ? label : String(element.props.value)
  return { value, label, disabled: Boolean(element.props.disabled) }
}

// Walks <option>, <optgroup> and fragments the way the browser reads them.
export function readChoices(children: ReactNode): Entry[] {
  const entries: Entry[] = []
  const visit = (node: ReactNode) => {
    Children.forEach(node, (child) => {
      if (!isValidElement(child)) return
      const element = child as ReactElement<{ value?: unknown; disabled?: boolean; label?: string; children?: ReactNode }>
      if (element.type === 'option') entries.push({ kind: 'choice', choice: choiceOf(element) })
      else if (element.type === 'optgroup') {
        const choices: Choice[] = []
        Children.forEach(element.props.children, (inner) => {
          if (isValidElement(inner) && inner.type === 'option') choices.push(choiceOf(inner as ReactElement<{ value?: unknown; disabled?: boolean; children?: ReactNode }>))
        })
        entries.push({ kind: 'group', label: String(element.props.label ?? ''), choices })
      } else if (element.type === Fragment || element.props.children) visit(element.props.children)
    })
  }
  visit(children)
  return entries
}

/** Every choice in order, groups flattened: what the keyboard and the trigger's label read. */
export function flatChoices(entries: readonly Entry[]): Choice[] {
  return entries.flatMap((entry) => (entry.kind === 'choice' ? [entry.choice] : entry.choices))
}

/** The entries whose label contains the search text (ignoring case); groups with no match are dropped. */
export function filterEntries(entries: readonly Entry[], search: string): Entry[] {
  const needle = search.trim().toLowerCase()
  if (needle === '') return [...entries]
  const matches = (choice: Choice) => choice.label.toLowerCase().includes(needle)
  return entries.flatMap((entry): Entry[] => {
    if (entry.kind === 'choice') return matches(entry.choice) ? [entry] : []
    const choices = entry.choices.filter(matches)
    return choices.length > 0 ? [{ ...entry, choices }] : []
  })
}

/** The index the arrow, Home and End keys move to from `from`: the next or previous enabled choice, clamped at the ends. */
export function stepIndex(choices: readonly Choice[], from: number, step: 'next' | 'previous' | 'first' | 'last'): number {
  const enabled = choices.flatMap((choice, index) => (choice.disabled ? [] : [index]))
  const next = enabled.find((index) => index > from) ?? enabled.at(-1)
  const previous = enabled.findLast((index) => index < from) ?? enabled.at(0)
  const target = { next, previous, first: enabled.at(0), last: enabled.at(-1) }[step]
  return target ?? -1
}

/**
 * Type-ahead: the first enabled choice whose label starts with what was typed. A single letter looks past the current
 * choice, so repeating a letter cycles through the matches; a longer word can start on the current choice.
 */
export function typeAheadIndex(choices: readonly Choice[], typed: string, from: number): number {
  const needle = typed.toLowerCase()
  if (needle === '' || choices.length === 0) return -1
  const start = typed.length === 1 ? from + 1 : from
  for (let offset = 0; offset < choices.length; offset += 1) {
    const index = (((start + offset) % choices.length) + choices.length) % choices.length
    const choice = choices.at(index)
    if (choice?.disabled === false && choice.label.toLowerCase().startsWith(needle)) return index
  }
  return -1
}
