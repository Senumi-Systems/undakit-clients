// @vitest-environment jsdom
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'
import type { ChangeEvent, ComponentProps } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Field } from './field'
import { SelectField, readChoices } from './select-field'

describe('SelectField', () => {
  it('shows the chosen option in the box and keeps the native select in step for forms', () => {
    render(<SelectField aria-label="Range" value="b" onChange={() => undefined} options={[{ value: 'a', label: 'Alpha' }, { value: 'b', label: 'Bravo' }]} />)
    expect(screen.getByRole('combobox', { name: 'Range' }).textContent).toBe('Bravo')
    const select = document.querySelector<HTMLSelectElement>('select')
    if (select === null) throw new Error('the hidden native select is missing')
    expect([...select.querySelectorAll('option')].map((option) => option.textContent)).toEqual(['Alpha', 'Bravo'])
    expect(select.value).toBe('b')
  })

  it('reads options, groups and fragments the way a native select would', () => {
    const entries = readChoices(
      <>
        <option value="">None</option>
        <option value="a" disabled>Alpha</option>
        <optgroup label="More">
          <option>Beta {1}</option>
        </optgroup>
        {false}
        {['x', 'y'].map((v) => <option key={v} value={v}>{v}</option>)}
      </>,
    )
    expect(entries).toEqual([
      { kind: 'choice', choice: { value: '', label: 'None', disabled: false } },
      { kind: 'choice', choice: { value: 'a', label: 'Alpha', disabled: true } },
      { kind: 'group', label: 'More', choices: [{ value: 'Beta 1', label: 'Beta 1', disabled: false }] },
      { kind: 'choice', choice: { value: 'x', label: 'x', disabled: false } },
      { kind: 'choice', choice: { value: 'y', label: 'y', disabled: false } },
    ])
  })

  it.each([
    { name: 'keeps a hidden native select with the chosen option selected', value: 'b', token: 'selected=""' },
    { name: 'is 36px with the control line border', value: 'b', token: 'h-9' },
    { name: 'is 44px and 16px text on phones', value: 'b', token: 'touch:min-h-11' },
    { name: 'draws the chevron over the box', value: 'b', token: 'right-2.5' },
  ])('$name', ({ value, token }) => {
    const html = renderToStaticMarkup(
      <SelectField value={value} onChange={() => undefined} aria-label="Pick">
        <option value="a">Alpha</option>
        <option value="b">Bravo</option>
      </SelectField>,
    )
    expect(html).toContain('<select')
    expect(html).toContain('role="combobox"')
    expect(html).toContain(token)
    expect(html).toContain('>Bravo<')
  })

  it('keeps the box blank when the value matches no option', () => {
    const html = renderToStaticMarkup(
      <SelectField value="" onChange={() => undefined} aria-label="Pick">
        <option value="a">Alpha</option>
      </SelectField>,
    )
    expect(html).toMatch(/<option value=""[^>]*hidden=""/)
  })

  it('takes its id and error state from a Field', () => {
    const html = renderToStaticMarkup(
      <Field id="role" label="Role" error="Choose a role.">
        <SelectField onChange={() => undefined}>
          <option value="a">Alpha</option>
        </SelectField>
      </Field>,
    )
    expect(html).toContain('id="role"')
    expect(html).toContain('aria-invalid="true"')
    expect(html).toContain('aria-describedby="role-error"')
  })

  it('warns in development when a select has fewer than six options', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined)
    try {
      renderToStaticMarkup(<SelectField id="few-options-check" onChange={() => undefined}><option value="a">A</option></SelectField>)
      renderToStaticMarkup(<SelectField id="many-options-check" onChange={() => undefined}>{['a', 'b', 'c', 'd', 'e', 'f'].map((v) => <option key={v} value={v}>{v}</option>)}</SelectField>)
      expect(warn).toHaveBeenCalledTimes(1)
      expect(String(warn.mock.calls[0][0])).toContain('few-options-check')
    } finally {
      warn.mockRestore()
    }
  })

  it('shows the prompt when nothing is chosen', () => {
    const html = renderToStaticMarkup(
      <SelectField value="" onChange={() => undefined} aria-label="Reason">
        <option value="" disabled>Choose reason</option>
        <option value="x">X</option>
      </SelectField>,
    )
    expect(html).toContain('Choose reason')
  })
})

// Dropdowns come from SelectField (ui/select-field.tsx), which draws its own list and keeps a hidden native select
// for forms. A raw <select> elsewhere would skip the drawn list, the design and the touch sizes.
describe('no native dropdowns', () => {
  const walk = (dir: string): string[] => readdirSync(dir).flatMap((name) => {
    const path = join(dir, name)
    if (statSync(path).isDirectory()) return walk(path)
    return name.endsWith('.tsx') && !name.endsWith('.test.tsx') ? [path] : []
  })

  it('has no raw <select> element in the app', () => {
    const offenders = walk(join(__dirname, '..', '..'))
      .filter((file) => !file.endsWith('select-field.tsx'))
      .filter((file) => /<select[\s>]/.test(readFileSync(file, 'utf8')))
    expect(offenders).toEqual([])
  })

  // Dates use the designed calendar (DatePicker), not the browser's.
  it('has no native date or datetime input in the app', () => {
    const offenders = walk(join(__dirname, '..', '..'))
      .filter((file) => !file.endsWith('date-picker.tsx'))
      .filter((file) => /type=["'{]\s*["']?(date|datetime-local)["']/.test(readFileSync(file, 'utf8')))
    expect(offenders).toEqual([])
  })
})

describe('SelectField autoOpen (inline cell editor)', () => {
  const choices = ['Open', 'Closed', 'Paused', 'Done', 'Archived', 'Other']
  const renderSelect = (props: Partial<ComponentProps<typeof SelectField>> = {}) => render(
    <SelectField aria-label="Stage" autoOpen value="Open" onChange={() => undefined} {...props}>
      {choices.map((choice) => <option key={choice} value={choice}>{choice}</option>)}
    </SelectField>,
  )

  afterEach(() => {
    cleanup()
  })

  it('opens its list on mount and focuses the chosen option', () => {
    renderSelect()
    expect(screen.getByRole('listbox')).toBeTruthy()
    expect(document.activeElement).toBe(screen.getByRole('option', { name: 'Open' }))
  })

  it('Escape closes the open list and returns focus to the box, without reaching the owner', async () => {
    const onKeyDown = vi.fn()
    renderSelect({ onKeyDown })
    await userEvent.setup().keyboard('{Escape}')
    expect(screen.queryByRole('listbox')).toBeNull()
    expect(document.activeElement).toBe(screen.getByRole('combobox', { name: 'Stage' }))
    expect(onKeyDown).not.toHaveBeenCalled()
  })

  it('Escape on a closed box reaches the owner so the editor can close and restore', async () => {
    const onKeyDown = vi.fn()
    renderSelect({ autoOpen: false, onKeyDown })
    screen.getByRole('combobox', { name: 'Stage' }).focus()
    await userEvent.setup().keyboard('{Escape}')
    expect(onKeyDown).toHaveBeenCalledWith(expect.objectContaining({ key: 'Escape' }))
  })
})

describe('SelectField list', () => {
  const renderSelect = (props: Partial<ComponentProps<typeof SelectField>> = {}) => {
    const onChange = vi.fn()
    render(
      <SelectField aria-label="Stage" value="Open" onChange={onChange} {...props}>
        <option value="Open">Open</option>
        <option value="Closed" disabled>Closed</option>
        <option value="Paused">Paused</option>
        <option value="Done">Done</option>
      </SelectField>,
    )
    return onChange
  }

  afterEach(() => {
    cleanup()
  })

  it('opens under the box and picks an option, handing onChange an event whose target.value is the new value', async () => {
    const seen: string[] = []
    const onChange = renderSelect({ onChange: (event: ChangeEvent<HTMLSelectElement>) => { seen.push(event.target.value) } })
    const user = userEvent.setup()
    await user.click(screen.getByRole('combobox', { name: 'Stage' }))
    await user.click(screen.getByRole('option', { name: 'Done' }))
    expect(seen).toEqual(['Done'])
    expect(onChange).not.toHaveBeenCalledWith(undefined)
    expect(screen.queryByRole('listbox')).toBeNull()
    expect(document.activeElement).toBe(screen.getByRole('combobox', { name: 'Stage' }))
  })

  it('arrow keys move through the enabled options and skip the disabled one', async () => {
    renderSelect()
    const user = userEvent.setup()
    await user.click(screen.getByRole('combobox', { name: 'Stage' }))
    await user.keyboard('{ArrowDown}')
    expect(document.activeElement).toBe(screen.getByRole('option', { name: 'Paused' }))
    await user.keyboard('{ArrowDown}')
    expect(document.activeElement).toBe(screen.getByRole('option', { name: 'Done' }))
    await user.keyboard('{Home}')
    expect(document.activeElement).toBe(screen.getByRole('option', { name: 'Open' }))
  })

  it('a letter typed on the box picks the matching option without opening the list', async () => {
    const seen: string[] = []
    renderSelect({ value: 'Open', onChange: (event: ChangeEvent<HTMLSelectElement>) => { seen.push(event.target.value) } })
    const user = userEvent.setup()
    screen.getByRole('combobox', { name: 'Stage' }).focus()
    await user.keyboard('d')
    expect(seen).toEqual(['Done'])
  })

  it('shows a search field above ten choices, filters as you type and says when nothing matches', async () => {
    const many = Array.from({ length: 12 }, (_, index) => `Item ${String(index + 1)}`)
    render(<SelectField aria-label="Pick" value="" onChange={() => undefined}>{many.map((label) => <option key={label} value={label}>{label}</option>)}</SelectField>)
    const user = userEvent.setup()
    await user.click(screen.getByRole('combobox', { name: 'Pick' }))
    const search = screen.getByRole('searchbox', { name: 'Search options' })
    await user.type(search, 'item 1')
    expect(screen.getAllByRole('option')).toHaveLength(4)
    await user.clear(search)
    await user.type(search, 'zzz')
    expect(screen.getByRole('status').textContent).toBe('No match')
  })

  it('draws groups as headings over their choices', async () => {
    render(
      <SelectField aria-label="Field" value="a" onChange={() => undefined}>
        <optgroup label="Own fields"><option value="a">Alpha</option></optgroup>
        <optgroup label="Supplier"><option value="b">Bravo</option></optgroup>
      </SelectField>,
    )
    await userEvent.setup().click(screen.getByRole('combobox', { name: 'Field' }))
    expect(screen.getByRole('group', { name: 'Supplier' }).contains(screen.getByRole('option', { name: 'Bravo' }))).toBe(true)
  })
})

describe('SelectField border widths', () => {
  const classes = (html: string) => (/<button[^>]*class="([^"]*)"/.exec(html)?.[1] ?? '').split(' ')
  const option = <option value="a">A</option>
  it('form selects keep the 1.5 px control border', () => {
    expect(classes(renderToStaticMarkup(<SelectField>{option}</SelectField>))).toContain('border-[1.5px]')
  })
  it('toolbar selects use the 1 px border', () => {
    const toolbar = classes(renderToStaticMarkup(<SelectField variant="toolbar">{option}</SelectField>))
    expect(toolbar).toContain('border')
    expect(toolbar).not.toContain('border-[1.5px]')
  })
})

describe('SelectField wrapper', () => {
  it('is block-level and full width when className asks for a width, so a label above it stacks', () => {
    const { container } = render(<SelectField name="provider" className="w-full"><option value="a">A</option><option value="b">B</option></SelectField>)
    const wrapper = container.firstElementChild as HTMLElement
    expect(wrapper.className).toContain('flex')
    expect(wrapper.className).toContain('w-full')
    expect(wrapper.className).not.toContain('inline-flex')
  })

  it('stays inline when no width is asked, so toolbars keep their row', () => {
    const { container } = render(<SelectField name="sort"><option value="a">A</option><option value="b">B</option></SelectField>)
    const wrapper = container.firstElementChild as HTMLElement
    expect(wrapper.className).toContain('inline-flex')
  })

  it('reserves room for the chevron on the box', () => {
    const { container } = render(<SelectField name="role" className="w-48"><option value="a">Add a role…</option></SelectField>)
    expect(container.querySelector('[role="combobox"]')?.className).toContain('pr-9')
  })
})
