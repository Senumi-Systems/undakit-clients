import { useId, useRef, useState, type ButtonHTMLAttributes, type KeyboardEvent, type ReactNode, type Ref, type SelectHTMLAttributes } from 'react'
import { Popover } from './popover'
import { selectControlClass } from './select-control'
import { usePhoneLayout } from '@/lib/phone-view'
import { cn } from '@/lib/utils'
import { DesignIcon } from './design-icon'
import { useFieldContext } from './field-context'
import { SelectList } from './select-list'
import { flatChoices, readChoices, stepIndex, typeAheadIndex, MIN_OPTIONS_HINT, type Choice, type Entry } from './select-model'

export { readChoices } from './select-model'

// The one dropdown. The box is the design's (Text input metrics, 36 px, 44 px on touch) and the list is drawn by us:
// a popover under the box on tablet and desktop, a bottom sheet on phones (the Popover's own sheet, as the Insights
// report picker uses). A hidden native <select> sits beside the box and carries name, required and the value, so a
// form reads and writes the field as it always did:
//
//   <SelectField value={x} onChange={(event) => set(event.target.value)}>
//     <option value="a">A</option>
//     <option value="b">B</option>
//   </SelectField>
//
// Use it for 6 or more options. Five or fewer: a segmented control or radio group. A long list you search: the same
// field, which shows a search field above ten choices. Do not write a raw <select> in the app; select-field.test.tsx
// enforces that. Only this file may.

const TYPE_WINDOW_MS = 700
const warned = new Set<string>()
const noop = () => undefined

// Development only, once per select: fewer than six options is a sign the control should be a segmented control.
function warnFewOptions(key: string, count: number) {
  if (!import.meta.env.DEV || count >= MIN_OPTIONS_HINT || warned.has(key)) return
  warned.add(key)
  console.warn(`SelectField "${key}" has ${count} options. Use a segmented control or radio group for five or fewer.`)
}

export type SelectFieldProps = Omit<SelectHTMLAttributes<HTMLSelectElement>, 'value' | 'defaultValue' | 'size'> & {
  ref?: Ref<HTMLSelectElement>
  value?: string | number | null
  defaultValue?: string | number
  /** Inline cell editors: open the list when they mount. */
  autoOpen?: boolean
  /** Toolbar and filter rows use the 1 px border; form fields keep 1.5 px. */
  variant?: 'default' | 'toolbar'
  /** The options as data, for callers that have no <option> children to write. Used instead of children. */
  options?: readonly { value: string; label: string; disabled?: boolean }[]
  /** Classes for the wrapper around the box, e.g. flex-1 to share a row. className styles the box itself. */
  wrapperClassName?: string
}

// The options as the list reads them: from the data prop when given, else from the children.
function entriesOf(options: SelectFieldProps['options'], children: ReactNode): Entry[] {
  if (!options) return readChoices(children)
  return options.map((option) => ({ kind: 'choice', choice: { value: option.value, label: option.label, disabled: Boolean(option.disabled) } }))
}

// The value the box holds: the one the caller controls, else the one the person chose.
function valueNow(value: SelectFieldProps['value'], chosen: string): string {
  if (value === undefined) return chosen
  return value === null ? '' : String(value)
}

interface TypedText {
  text: string
  time: number
}

function valueAt(choices: readonly Choice[], index: number): string | null {
  return index < 0 ? null : (choices.at(index)?.value ?? null)
}

// What the box shows for the current value: the chosen choice, whether it reads as a placeholder, and whether a hidden
// blank option keeps the box empty (no option for "nothing chosen" and no match).
function boxState(choices: readonly Choice[], at: number): { selected: Choice | undefined; placeholder: boolean; blank: boolean } {
  const selected = at < 0 ? undefined : choices.at(at)
  const placeholder = selected === undefined || selected.value === '' || selected.disabled
  const blank = !choices.some((choice) => choice.value === '') && at === -1
  return { selected, placeholder, blank }
}

function invalidOf(field: { invalid: boolean } | null, ariaInvalid: boolean | 'true' | 'false' | 'grammar' | 'spelling' | undefined): boolean {
  return Boolean(field?.invalid) || ariaInvalid === true || ariaInvalid === 'true'
}

// What a key picks on the closed box: the value to commit, or null when the key does nothing here.
function pickForKey(event: KeyboardEvent<HTMLElement>, choices: readonly Choice[], at: number, typed: TypedText): { value: string | null; typed: TypedText } | null {
  if (event.key === 'Home' || event.key === 'End') return { value: valueAt(choices, stepIndex(choices, at, event.key === 'Home' ? 'first' : 'last')), typed }
  if (event.key.length !== 1 || event.metaKey || event.ctrlKey) return null
  const text = event.timeStamp - typed.time < TYPE_WINDOW_MS ? typed.text + event.key : event.key
  return { value: valueAt(choices, typeAheadIndex(choices, text, at)), typed: { text, time: event.timeStamp } }
}

// The box's classes: the shared control box, the placeholder and error colours, and the caller's classes last.
function boxClass(variant: 'default' | 'toolbar', placeholder: boolean, invalid: boolean, className: string | undefined): string {
  // pr-9 keeps the text clear of the chevron, which sits 10 px in from the box edge.
  return selectControlClass(variant, cn('truncate text-left', placeholder && 'text-ws-ink-3', invalid && 'border-ws-red', className, 'pr-9'))
}

// A caller that sizes the box (w-full, w-48, min-w-…) gets a block-level wrapper, so a label above it stacks.
// Other callers keep the inline wrapper their toolbars and filter rows sit beside.
/** The box's max-width tokens, so a full-width wrapper stops where the box does and the chevron stays inside it. */
function maxWidthOf(className: string | undefined): string {
  return (className ?? '').split(/\s+/).filter((token) => token.startsWith('max-w-')).join(' ')
}

function wantsWidth(className: string | undefined): boolean {
  return /(^|\s)(w|min-w)-/.test(className ?? '')
}

function describedByOf(own: string | undefined, field: string | undefined): string | undefined {
  return [own, field].filter(Boolean).join(' ') || undefined
}

// The text the list is named with: the caller's aria-label, else the text of the label that points at the box.
function nameOf(box: HTMLButtonElement | null, ariaLabel: string | undefined): string {
  const labels = Array.from(box?.labels ?? [])
  return ariaLabel ?? labels.at(0)?.textContent ?? ''
}

// The hidden native select: name, required and the value for forms; keyboard and screen readers skip it.
function HiddenSelect({ setSelect, current, blank, options, children, onChange, ...rest }: Readonly<{
  setSelect: (element: HTMLSelectElement | null) => void
  current: string
  blank: boolean
  options: SelectFieldProps['options']
  children: ReactNode
  onChange: SelectFieldProps['onChange']
  name?: string
  required?: boolean
  form?: string
  autoComplete?: string
  disabled?: boolean
}>) {
  return (
    <select
      {...rest}
      ref={setSelect}
      value={current}
      onChange={onChange ?? noop}
      tabIndex={-1}
      aria-hidden="true"
      className="sr-only"
    >
      {blank && <option value="" disabled hidden />}
      {options ? options.map((option) => <option key={option.value} value={option.value} disabled={option.disabled}>{option.label}</option>) : children}
    </select>
  )
}

export function SelectField({ id, name, value, defaultValue, disabled, className, wrapperClassName, children, ref, autoOpen = false, variant = 'default', options, onChange, required, form, autoComplete, onKeyDown, ...props }: SelectFieldProps) {
  const field = useFieldContext()
  const generatedId = useId()
  const listId = `${generatedId}-list`
  const triggerId = id ?? field?.id ?? `${generatedId}-box`
  // Phones get the sheet's 48 px rows, with the same phone check as the Popover's sheet.
  const phone = usePhoneLayout()
  const selectRef = useRef<HTMLSelectElement | null>(null)
  const setSelect = (element: HTMLSelectElement | null) => {
    selectRef.current = element
    if (typeof ref === 'function') ref(element)
    else if (ref) (ref as { current: HTMLSelectElement | null }).current = element
  }
  const triggerRef = useRef<HTMLButtonElement | null>(null)
  const typedRef = useRef<TypedText>({ text: '', time: 0 })
  const [open, setOpen] = useState(autoOpen && !disabled)
  const [anchorWidth, setAnchorWidth] = useState(0)
  const [labelText, setLabelText] = useState('')
  const [chosen, setChosen] = useState(() => (defaultValue === undefined ? '' : String(defaultValue)))

  const entries = entriesOf(options, children)
  const choices = flatChoices(entries)
  warnFewOptions(id ?? name ?? 'select', choices.length)
  const current = valueNow(value, chosen)
  const at = choices.findIndex((choice) => choice.value === current)
  const { selected, placeholder, blank } = boxState(choices, at)
  const describedBy = describedByOf(props['aria-describedby'], field?.describedBy)
  const invalid = invalidOf(field, props['aria-invalid'])

  const openList = () => {
    if (disabled) return
    setAnchorWidth(triggerRef.current?.getBoundingClientRect().width ?? 0)
    setLabelText(nameOf(triggerRef.current, props['aria-label']))
    setOpen(true)
  }
  const closeList = (restoreFocus: boolean) => {
    setOpen(false)
    if (restoreFocus) triggerRef.current?.focus()
  }

  // Sets the value the way a browser does and fires change, so onChange receives an event whose target.value is the new value.
  const commit = (next: string) => {
    const select = selectRef.current
    if (select && select.value !== next) {
      Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value')?.set?.call(select, next)
      select.dispatchEvent(new Event('change', { bubbles: true }))
    }
    setChosen(next)
    closeList(true)
  }

  // The closed box: arrows open the list; Home, End and typed letters pick a choice directly.
  const onTriggerKeyDown = (event: KeyboardEvent<HTMLButtonElement>) => {
    onKeyDown?.(event as unknown as KeyboardEvent<HTMLSelectElement>)
    if (event.defaultPrevented || disabled) return
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault()
      openList()
      return
    }
    const pick = pickForKey(event, choices, at, typedRef.current)
    if (!pick) return
    typedRef.current = pick.typed
    if (pick.value === null) return
    event.preventDefault()
    commit(pick.value)
  }

  const trigger = (
    <button
      {...(props as unknown as ButtonHTMLAttributes<HTMLButtonElement>)}
      ref={triggerRef}
      type="button"
      role="combobox"
      id={triggerId}
      aria-haspopup="listbox"
      aria-expanded={open}
      aria-controls={open ? listId : undefined}
      aria-invalid={invalid || undefined}
      aria-describedby={describedBy}
      disabled={disabled}
      onClick={() => { if (open) closeList(true); else openList() }}
      onKeyDown={onTriggerKeyDown}
      data-ellipsis="ok"
      className={boxClass(variant, placeholder, invalid, className)}
    >
      {selected?.label ?? ''}
    </button>
  )

  return (
    <div className={cn('relative max-w-full min-w-0 align-middle', wantsWidth(className) ? cn('flex w-full', maxWidthOf(className)) : 'inline-flex', wrapperClassName)}>
      <HiddenSelect
        setSelect={setSelect}
        name={name}
        required={required}
        form={form}
        autoComplete={autoComplete}
        disabled={disabled}
        current={current}
        blank={blank}
        options={options}
        onChange={onChange}
      >
        {children}
      </HiddenSelect>
      <Popover
        open={open}
        onOpenChange={(next) => { if (next) openList(); else closeList(false) }}
        label={labelText || 'Choose'}
        title={phone && labelText !== '' ? labelText : null}
        trigger={trigger}
        anchorClassName="w-full min-w-0 max-w-full"
        width={anchorWidth}
        sheet
        className={phone ? 'max-h-[86%]' : undefined}
      >
        <SelectList entries={entries} value={current} listId={listId} labelledBy={triggerId} roomy={phone} onPick={commit} onDismiss={closeList} />
      </Popover>
      <DesignIcon name="chevronDown" size={16} className="pointer-events-none absolute top-1/2 right-2.5 -translate-y-1/2 text-ws-ink-3" />
    </div>
  )
}
