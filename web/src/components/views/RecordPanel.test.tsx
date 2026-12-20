// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { clearAppRoots, stubAppWidth } from '@/test/app-root-width'
import type { Workflow } from '@/types/undakit'
import type { useRecordDocument } from './use-record-document'
import { toast } from '@/components/ui/toast'
import { RecordPanel } from './RecordPanel'
import { RealtimeConnectionProvider } from '@/lib/realtime'
import type { RealtimeConnectionState } from '@/types/api'

type RecordState = ReturnType<typeof useRecordDocument>

const state = vi.hoisted(() => ({ record: null as unknown as RecordState, args: null as null | { onSaved?: () => void; creating?: boolean; onCreated?: (name: string) => void } }))
vi.mock('./use-record-document', () => ({ useRecordDocument: (args: { onSaved?: () => void; creating?: boolean; onCreated?: (name: string) => void }) => { state.args = args; return state.record } }))
vi.mock('@/components/ui/toast', () => ({ toast: { show: vi.fn() } }))
vi.mock('@/lib/auth-store', () => ({ useAuthStore: (select: (value: { user: { roles: string[] } }) => unknown) => select({ user: { roles: ['Manager'] } }) }))

const workflow: Workflow = {
  state_field: 'status',
  states: [
    { state: 'Draft', doc_status: 0, allow_edit: 'all', style: 'default' },
    { state: 'Submitted', doc_status: 1, allow_edit: 'all', style: 'info' },
    { state: 'Paid', doc_status: 1, allow_edit: 'all', style: 'success' },
    { state: 'Cancelled', doc_status: 2, allow_edit: 'all', style: 'danger' },
  ],
  transitions: [
    { action: 'Record payment', from: 'Submitted', to: 'Paid', allowed: 'all' },
    { action: 'Cancel sale', from: 'Submitted', to: 'Cancelled', allowed: 'all' },
  ],
}

function setRecord(overrides: { status?: string | null; workflow?: Workflow; canWrite?: boolean; loadError?: boolean; dirty?: boolean; docStatus?: number; saving?: boolean } = {}) {
  const transitionTo = vi.fn().mockResolvedValue(undefined)
  const handleSave = vi.fn()
  const discardEdits = vi.fn()
  state.record = {
    handleSave,
    saving: overrides.saving ?? false,
    dt: { name: 'Sale', fields: [{ fieldname: 'customer', fieldtype: 'Data', label: 'Customer' }] },
    recordTitle: 'S-0425',
    canWrite: overrides.canWrite ?? true,
    isDirty: overrides.dirty ?? false,
    // As in the hook: the status comes from the loaded record until the draft merge fills formData.
    formData: {},
    fieldErrors: {},
    currency: 'KES',
    handleFieldChange: vi.fn(),
    handleRowsChange: vi.fn(),
    schemaQuery: { data: { workflow: 'workflow' in overrides ? overrides.workflow : workflow }, isError: false },
    workflow: 'workflow' in overrides ? overrides.workflow : workflow,
    docQuery: { data: { name: 'S-0425', status: 'status' in overrides ? overrides.status : 'Submitted', doc_status: overrides.docStatus ?? 0, _version: '3' }, isError: Boolean(overrides.loadError) },
    historyQuery: { data: [{}, {}, {}] },
    historyUserLabels: new Map(),
    transitionTo,
    discardEdits,
    changedFields: [],
    collidingFields: [],
    conflictLatest: null,
    conflictChoices: {},
    setConflictChoices: vi.fn(),
    mergeLatestChanges: vi.fn(),
    draftStorageError: null,
    error: null,
    canCreate: false,
  } as unknown as RecordState
  return { transitionTo, handleSave, discardEdits }
}

function renderPanel(props: Partial<React.ComponentProps<typeof RecordPanel>> = {}) {
  const handlers = { onPrevious: vi.fn(), onNext: vi.fn(), onClose: vi.fn() }
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  render(<QueryClientProvider client={client}><RecordPanel doctype="Sale" name="S-0425" index={1} total={5} {...handlers} {...props} /></QueryClientProvider>)
  return handlers
}

afterEach(() => cleanup())

describe('record panel height', () => {
  it('is fixed under the 52px top bar so it fills the viewport, not the list height', () => {
    setRecord()
    renderPanel()
    const dialog = screen.getByRole('dialog', { name: 'S-0425' })
    expect(dialog.className).toContain('fixed')
    expect(dialog.className).toContain('top-[52px]')
    expect(dialog.className).toContain('bottom-0')
    expect(dialog.className).not.toMatch(/(^| )absolute( |$)/)
  })
})

describe('record panel live status', () => {
  const PAUSED = 'Live updates paused. Changes by others appear when you reload.'

  function renderWithRealtime(value: RealtimeConnectionState) {
    setRecord()
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    render(<QueryClientProvider client={client}><RealtimeConnectionProvider value={value}><RecordPanel doctype="Sale" name="S-0425" index={1} total={5} onPrevious={vi.fn()} onNext={vi.fn()} onClose={vi.fn()} /></RealtimeConnectionProvider></QueryClientProvider>)
  }

  afterEach(() => vi.useRealTimers())

  it.each(['connected', 'connecting'] as const)('shows no status line while %s', (state) => {
    vi.useFakeTimers()
    renderWithRealtime({ state })
    act(() => vi.advanceTimersByTime(60_000))
    expect(screen.queryByText(PAUSED)).toBeNull()
    expect(screen.queryByText(/Live updates are/u)).toBeNull()
  })

  it('shows the paused line only after the connection has been down for 5 s', () => {
    vi.useFakeTimers()
    renderWithRealtime({ state: 'reconnecting' })
    act(() => vi.advanceTimersByTime(4_999))
    expect(screen.queryByText(PAUSED)).toBeNull()
    act(() => vi.advanceTimersByTime(1))
    expect(screen.getByText(PAUSED).getAttribute('role')).toBe('status')
  })
})

describe('record panel header', () => {
  it('shows the type label, position, title and status pill, with named navigation buttons', () => {
    setRecord()
    renderPanel()
    const dialog = screen.getByRole('dialog', { name: 'S-0425' })
    expect(within(dialog).getByText('Sale')).toBeTruthy()
    expect(within(dialog).getByText('2 of 5')).toBeTruthy()
    expect(within(dialog).getByRole('heading', { level: 2, name: 'S-0425' })).toBeTruthy()
    // The status appears twice: the pill and the current step of the progress strip.
    expect(within(dialog).getAllByText('Submitted')).toHaveLength(2)
    expect(screen.getByRole('button', { name: 'Previous record' }).getAttribute('title')).toBe('Previous (K)')
    expect(screen.getByRole('button', { name: 'Next record' }).getAttribute('title')).toBe('Next (J)')
    expect(screen.getByRole('button', { name: 'Close' }).getAttribute('title')).toBe('Close (Esc)')
  })

  it.each([
    { name: 'first record disables previous', index: 0, total: 5, previousDisabled: true, nextDisabled: false },
    { name: 'last record disables next', index: 4, total: 5, previousDisabled: false, nextDisabled: true },
    { name: 'record not in the list disables both', index: -1, total: 5, previousDisabled: true, nextDisabled: true },
  ])('$name', ({ index, total, previousDisabled, nextDisabled }) => {
    setRecord()
    renderPanel({ index, total })
    expect((screen.getByRole('button', { name: 'Previous record' }) as HTMLButtonElement).disabled).toBe(previousDisabled)
    expect((screen.getByRole('button', { name: 'Next record' }) as HTMLButtonElement).disabled).toBe(nextDisabled)
  })

  it('hides the position when the record is not in the list', () => {
    setRecord()
    renderPanel({ index: -1 })
    expect(screen.queryByText(/ of 5$/)).toBeNull()
  })

  it('omits the status pill when the record has no status', () => {
    setRecord({ status: null, workflow: undefined })
    renderPanel()
    expect(screen.queryByText('Submitted')).toBeNull()
  })
})

describe('record panel header at desktop width', () => {
  beforeEach(() => {
    vi.stubGlobal('matchMedia', vi.fn((query: string) => ({ matches: query.includes('min-width: 1024px'), media: query, addEventListener: vi.fn(), removeEventListener: vi.fn() })))
  })
  afterEach(() => vi.unstubAllGlobals())

  it('shows the pill, the current step and the actions before the draft merge has filled the form', () => {
    // The loaded record carries the status; formData is still empty (the draft loads after it).
    setRecord()
    renderPanel()
    const dialog = screen.getByRole('dialog', { name: 'S-0425' })
    expect(within(dialog).getAllByText('Submitted')).toHaveLength(2)
    expect(within(dialog).getByRole('list', { name: 'Progress: 2 of 3' })).toBeTruthy()
    expect(within(dialog).getByRole('listitem', { name: 'Progress: step 2 of 3, Submitted' }).getAttribute('aria-current')).toBe('step')
    expect(within(dialog).getByRole('button', { name: 'Record payment' })).toBeTruthy()
    expect(within(dialog).getByRole('button', { name: 'Cancel sale' })).toBeTruthy()
  })
})

describe('record panel keys', () => {
  it.each([
    { key: 'j', callback: 'onNext' },
    { key: 'k', callback: 'onPrevious' },
    { key: 'Escape', callback: 'onClose' },
  ] as const)('$key calls $callback', ({ key, callback }) => {
    setRecord()
    const handlers = renderPanel()
    fireEvent.keyDown(window, { key })
    expect(handlers[callback]).toHaveBeenCalledTimes(1)
  })

  it('ignores keys typed into a field', () => {
    setRecord()
    const handlers = renderPanel()
    const input = document.createElement('input')
    document.body.appendChild(input)
    fireEvent.keyDown(input, { key: 'j' })
    input.remove()
    expect(handlers.onNext).not.toHaveBeenCalled()
  })

  it('E starts editing when the user can write, and Escape cancels the edit before closing', () => {
    setRecord()
    const handlers = renderPanel()
    const dialog = screen.getByRole('dialog', { name: 'S-0425' })
    expect(dialog.getAttribute('data-mode')).toBe('view')
    fireEvent.keyDown(window, { key: 'e' })
    expect(dialog.getAttribute('data-mode')).toBe('edit')
    fireEvent.keyDown(window, { key: 'Escape' })
    expect(dialog.getAttribute('data-mode')).toBe('view')
    expect(handlers.onClose).not.toHaveBeenCalled()
  })

  it.each([
    { name: 'a submitted record', docStatus: 1 },
    { name: 'a cancelled record', docStatus: 2 },
  ])('hides Edit and E for $name', ({ docStatus }) => {
    setRecord({ docStatus })
    renderPanel()
    expect(screen.queryByRole('button', { name: /Edit/ })).toBeNull()
    fireEvent.keyDown(window, { key: 'e' })
    expect(screen.getByRole('dialog', { name: 'S-0425' }).getAttribute('data-mode')).toBe('view')
  })

  it('E does nothing without write permission', () => {
    setRecord({ canWrite: false })
    renderPanel()
    fireEvent.keyDown(window, { key: 'e' })
    expect(screen.getByRole('dialog', { name: 'S-0425' }).getAttribute('data-mode')).toBe('view')
    expect(screen.queryByRole('button', { name: /Edit/ })).toBeNull()
  })
})

describe('record panel progress strip', () => {
  it('lists the states in order without the cancelled-like state, marking the current step', () => {
    setRecord()
    renderPanel()
    const strip = screen.getByRole('list', { name: 'Progress: 2 of 3' })
    const steps = within(strip).getAllByRole('listitem')
    expect(steps.map((step) => step.getAttribute('aria-label'))).toEqual([
      'Progress: step 1 of 3, Draft',
      'Progress: step 2 of 3, Submitted',
      'Progress: step 3 of 3, Paid',
    ])
    expect(steps.map((step) => step.getAttribute('aria-current'))).toEqual([null, 'step', null])
    expect(within(strip).queryByText('Cancelled')).toBeNull()
  })

  it('renders no strip when the record type has no workflow', () => {
    setRecord({ workflow: undefined })
    renderPanel()
    expect(screen.queryByRole('list', { name: /Progress/ })).toBeNull()
  })
})

describe('record panel actions', () => {
  it('shows transitions in order, then Edit with its E key', () => {
    setRecord()
    renderPanel()
    const buttons = screen.getAllByRole('button').map((button) => button.textContent)
    const actionRow = buttons.slice(buttons.indexOf('Record payment'), buttons.indexOf('Record payment') + 3)
    expect(actionRow).toEqual(['Record payment', 'Cancel sale', 'EditE'])
    expect(screen.getByRole('button', { name: 'Cancel sale' }).className).toContain('text-ws-red')
    expect(screen.getByRole('button', { name: 'Record payment' }).className).toContain('bg-ws-action')
  })

  it('runs a transition to its target state', () => {
    const { transitionTo } = setRecord()
    renderPanel()
    fireEvent.click(screen.getByRole('button', { name: 'Record payment' }))
    expect(transitionTo).toHaveBeenCalledWith('Paid')
  })

  it('hides the action row while editing', () => {
    setRecord()
    renderPanel()
    fireEvent.keyDown(window, { key: 'e' })
    expect(screen.queryByRole('button', { name: 'Record payment' })).toBeNull()
  })
})

describe('record panel tabs', () => {
  it('selects one tab at a time and shows the activity count', () => {
    setRecord()
    renderPanel()
    const details = screen.getByRole('tab', { name: 'Details' })
    const notes = screen.getByRole('tab', { name: /Notes and history/ })
    expect(details.getAttribute('aria-selected')).toBe('true')
    expect(notes.textContent).toBe('Notes and history3')
    fireEvent.click(notes)
    expect(details.getAttribute('aria-selected')).toBe('false')
    expect(notes.getAttribute('aria-selected')).toBe('true')
    expect(screen.queryByRole('heading', { level: 3, name: 'Details' })).toBeNull()
  })

  it('renders the details body on the Details tab', () => {
    setRecord()
    renderPanel()
    expect(screen.getByRole('heading', { level: 3, name: 'Details' })).toBeTruthy()
  })

  it('shows the record history on the notes tab, by the actor\'s name', () => {
    setRecord()
    state.record.historyQuery = { data: [{ actor: 'amina@example.test', action: 'created', created_at: '2026-11-14T16:02:00Z', changes: [] }] } as never
    state.record.historyUserLabels = new Map([['amina@example.test', 'Amina W.']])
    renderPanel()
    fireEvent.click(screen.getByRole('tab', { name: /Notes and history/ }))
    const activity = screen.getByRole('list', { name: 'Activity' })
    expect(within(activity).getByText('Amina W.')).toBeTruthy()
    expect(within(activity).getByText('Record created')).toBeTruthy()
  })
})

describe('record panel load states', () => {
  it('shows an alert when the record cannot load', () => {
    setRecord({ loadError: true })
    renderPanel()
    expect(screen.getByRole('alert').textContent).toContain('Could not load this record')
    expect(screen.queryByRole('heading', { level: 3, name: 'Details' })).toBeNull()
  })
})

describe('unsaved changes', () => {
  it('asks before moving, with the designed copy, and keeps the edit on cancel', () => {
    setRecord({ dirty: true })
    const handlers = renderPanel()
    fireEvent.keyDown(window, { key: 'e' })
    fireEvent.click(screen.getByRole('button', { name: 'Next record' }))
    const dialog = screen.getByRole('alertdialog', { name: 'Discard your changes?' })
    expect(within(dialog).getByText('Your edits to S-0425 are not saved.')).toBeTruthy()
    fireEvent.click(within(dialog).getByRole('button', { name: 'Keep editing' }))
    expect(handlers.onNext).not.toHaveBeenCalled()
    expect(screen.queryByRole('alertdialog', { name: 'Discard your changes?' })).toBeNull()
  })

  it('moves to the next record once the user discards', () => {
    setRecord({ dirty: true })
    const handlers = renderPanel()
    fireEvent.keyDown(window, { key: 'e' })
    fireEvent.click(screen.getByRole('button', { name: 'Next record' }))
    fireEvent.click(within(screen.getByRole('alertdialog', { name: 'Discard your changes?' })).getByRole('button', { name: 'Discard' }))
    expect(handlers.onNext).toHaveBeenCalledTimes(1)
  })
})

describe('record panel workflow moves', () => {
  const deleteWorkflow: Workflow = {
    state_field: 'status',
    states: [
      { state: 'Draft', doc_status: 0, allow_edit: 'all', style: 'default' },
      { state: 'Deleted', doc_status: 2, allow_edit: 'all', style: 'danger' },
    ],
    transitions: [{ action: 'Delete draft', from: 'Draft', to: 'Deleted', allowed: 'all' }],
  }

  afterEach(() => vi.mocked(toast.show).mockClear())

  it('asks before a destructive move, with the designed copy, and keeps the record on Keep it', () => {
    const { transitionTo } = setRecord()
    const handlers = renderPanel()
    fireEvent.click(screen.getByRole('button', { name: 'Cancel sale' }))
    const dialog = screen.getByRole('alertdialog', { name: 'Cancel S-0425?' })
    expect(within(dialog).getByText('S-0425 stays in the records as cancelled.')).toBeTruthy()
    expect(transitionTo).not.toHaveBeenCalled()
    fireEvent.click(within(dialog).getByRole('button', { name: 'Keep it' }))
    expect(transitionTo).not.toHaveBeenCalled()
    expect(handlers.onClose).not.toHaveBeenCalled()
  })

  it('runs the destructive move once the user confirms, with the action label on the button', () => {
    const { transitionTo } = setRecord()
    renderPanel()
    fireEvent.click(screen.getByRole('button', { name: 'Cancel sale' }))
    fireEvent.click(within(screen.getByRole('alertdialog', { name: 'Cancel S-0425?' })).getByRole('button', { name: 'Cancel sale' }))
    expect(transitionTo).toHaveBeenCalledWith('Cancelled')
  })

  it('uses the draft-removal copy when the destructive move deletes the draft', () => {
    setRecord({ status: 'Draft', workflow: deleteWorkflow })
    renderPanel()
    fireEvent.click(screen.getByRole('button', { name: 'Delete draft' }))
    const dialog = screen.getByRole('alertdialog', { name: 'Delete S-0425?' })
    expect(within(dialog).getByText('The draft is removed. This can’t be undone.')).toBeTruthy()
    expect(within(dialog).getByRole('button', { name: 'Delete draft' })).toBeTruthy()
  })

  it('does not close the panel when Escape dismisses the confirm', () => {
    setRecord()
    const handlers = renderPanel()
    fireEvent.click(screen.getByRole('button', { name: 'Cancel sale' }))
    fireEvent.keyDown(window, { key: 'Escape' })
    expect(handlers.onClose).not.toHaveBeenCalled()
  })

  it('runs an ordinary move at once and offers Undo when an action leads back', async () => {
    const reopenable: Workflow = { ...workflow, transitions: [...workflow.transitions, { action: 'Reopen', from: 'Paid', to: 'Submitted', allowed: 'all' }] }
    const { transitionTo } = setRecord({ workflow: reopenable })
    renderPanel()
    fireEvent.click(screen.getByRole('button', { name: 'Record payment' }))
    expect(screen.queryByRole('dialog', { name: /Record payment/ })).toBeNull()
    await vi.waitFor(() => expect(toast.show).toHaveBeenCalledWith({ message: 'S-0425 moved to Paid', undo: expect.any(Function) }))
    const undo = vi.mocked(toast.show).mock.calls[0][0].undo
    undo?.()
    expect(transitionTo).toHaveBeenLastCalledWith('Submitted')
  })

  it('offers no Undo when no action leads back to the status it left', async () => {
    setRecord()
    renderPanel()
    fireEvent.click(screen.getByRole('button', { name: 'Record payment' }))
    await vi.waitFor(() => { expect(vi.mocked(toast).show.mock.calls[0]?.[0]).toEqual({ message: 'S-0425 moved to Paid', undo: undefined }) })
  })

  it('reports a deleted draft without an Undo', async () => {
    const { transitionTo } = setRecord({ status: 'Draft', workflow: deleteWorkflow })
    transitionTo.mockResolvedValueOnce({ _version: '4' })
    renderPanel()
    fireEvent.click(screen.getByRole('button', { name: 'Delete draft' }))
    fireEvent.click(within(screen.getByRole('alertdialog', { name: 'Delete S-0425?' })).getByRole('button', { name: 'Delete draft' }))
    await vi.waitFor(() => expect(toast.show).toHaveBeenCalledWith({ message: 'S-0425 deleted' }))
  })
})

describe('record panel edit footer', () => {
  it('shows Cancel with Esc and Save with Ctrl Enter only while editing', () => {
    setRecord()
    renderPanel()
    expect(screen.queryByRole('button', { name: /Save/ })).toBeNull()
    fireEvent.keyDown(window, { key: 'e' })
    const cancel = screen.getByRole('button', { name: /Cancel/ })
    const save = screen.getByRole('button', { name: /Save/ })
    expect(cancel.textContent).toBe('CancelEsc')
    expect(save.textContent).toBe('SaveCtrl↵')
    expect(save.querySelector('kbd')?.className).toContain('bg-transparent')
  })

  it('Cancel leaves edit mode and keeps the panel open', () => {
    setRecord()
    const handlers = renderPanel()
    fireEvent.keyDown(window, { key: 'e' })
    fireEvent.click(screen.getByRole('button', { name: /Cancel/ }))
    expect(screen.getByRole('dialog', { name: 'S-0425' }).getAttribute('data-mode')).toBe('view')
    expect(handlers.onClose).not.toHaveBeenCalled()
  })

  it('Cancel with unsaved changes asks first, and Discard restores the saved record', () => {
    const { discardEdits } = setRecord({ dirty: true })
    renderPanel()
    fireEvent.keyDown(window, { key: 'e' })
    fireEvent.click(screen.getByRole('button', { name: /Cancel/ }))
    const dialog = screen.getByRole('alertdialog', { name: 'Discard your changes?' })
    expect(discardEdits).not.toHaveBeenCalled()
    fireEvent.click(within(dialog).getByRole('button', { name: 'Keep editing' }))
    expect(screen.getByRole('dialog', { name: 'S-0425' }).getAttribute('data-mode')).toBe('edit')
    fireEvent.click(screen.getByRole('button', { name: /Cancel/ }))
    fireEvent.click(within(screen.getByRole('alertdialog', { name: 'Discard your changes?' })).getByRole('button', { name: 'Discard' }))
    expect(discardEdits).toHaveBeenCalledTimes(1)
    expect(screen.getByRole('dialog', { name: 'S-0425' }).getAttribute('data-mode')).toBe('view')
  })

  it('Escape with unsaved changes asks before discarding', () => {
    const { discardEdits } = setRecord({ dirty: true })
    renderPanel()
    fireEvent.keyDown(window, { key: 'e' })
    fireEvent.keyDown(window, { key: 'Escape' })
    expect(screen.getByRole('alertdialog', { name: 'Discard your changes?' })).toBeTruthy()
    expect(discardEdits).not.toHaveBeenCalled()
    // The open confirm hides the panel from the accessible tree, so read its mode directly.
    expect(document.querySelector('[data-mode]')?.getAttribute('data-mode')).toBe('edit')
  })

  it('Cancel with no changes returns to view without asking', () => {
    const { discardEdits } = setRecord({ dirty: false })
    renderPanel()
    fireEvent.keyDown(window, { key: 'e' })
    fireEvent.click(screen.getByRole('button', { name: /Cancel/ }))
    expect(screen.queryByRole('alertdialog', { name: 'Discard your changes?' })).toBeNull()
    expect(discardEdits).toHaveBeenCalledTimes(1)
    expect(screen.getByRole('dialog', { name: 'S-0425' }).getAttribute('data-mode')).toBe('view')
  })

  it('Save saves the record', () => {
    const { handleSave } = setRecord()
    renderPanel()
    fireEvent.keyDown(window, { key: 'e' })
    fireEvent.click(screen.getByRole('button', { name: /Save/ }))
    expect(handleSave).toHaveBeenCalledTimes(1)
  })

  it('Ctrl Enter saves while editing, and does nothing in view mode', () => {
    const { handleSave } = setRecord()
    renderPanel()
    fireEvent.keyDown(window, { key: 'Enter', ctrlKey: true })
    expect(handleSave).not.toHaveBeenCalled()
    fireEvent.keyDown(window, { key: 'e' })
    fireEvent.keyDown(window, { key: 'Enter', metaKey: true })
    expect(handleSave).toHaveBeenCalledTimes(1)
  })

  it('shows Save busy and disabled while saving', () => {
    setRecord({ saving: true })
    renderPanel()
    fireEvent.keyDown(window, { key: 'e' })
    const save = screen.getByRole('button', { name: /Save/ }) as HTMLButtonElement
    expect(save.disabled).toBe(true)
    expect(save.getAttribute('aria-busy')).toBe('true')
  })

  it('returns to view mode after a successful save', () => {
    setRecord()
    renderPanel()
    fireEvent.keyDown(window, { key: 'e' })
    act(() => state.args?.onSaved?.())
    expect(screen.getByRole('dialog', { name: 'S-0425' }).getAttribute('data-mode')).toBe('view')
  })
})

describe('record panel layout by app width', () => {
  afterEach(() => clearAppRoots())

  it.each([
    { width: 1440, layout: 'split', shadow: false },
    { width: 1100, layout: 'overlay', shadow: true },
  ])('renders as $layout at $width px', ({ width, layout, shadow }) => {
    stubAppWidth(width)
    setRecord()
    renderPanel()
    const dialog = screen.getByRole('dialog', { name: 'S-0425' })
    expect(dialog.getAttribute('data-layout')).toBe(layout)
    expect(dialog.className.includes('shadow-[-16px_0_40px')).toBe(shadow)
  })

  it('stays an overlay on a phone in Desktop site mode, where the viewport reads wider than the app', () => {
    const innerWidth = window.innerWidth
    try {
      window.innerWidth = 980
      stubAppWidth(390)
      setRecord()
      renderPanel()
      expect(screen.getByRole('dialog', { name: 'S-0425' }).getAttribute('data-layout')).toBe('overlay')
    } finally {
      window.innerWidth = innerWidth
    }
  })

  it.each([
    '@max-[760px]/ws:left-0', '@max-[760px]/ws:top-2', '@max-[760px]/ws:bottom-0', '@max-[760px]/ws:z-[45]', '@max-[760px]/ws:w-auto',
    '@max-[760px]/ws:rounded-t-2xl', '@max-[760px]/ws:border-l-0', '@max-[760px]/ws:shadow-[0_-12px_40px_var(--ws-shade-3)]',
  ])('phone sheet styles the panel with the container variant %s', (className) => {
    setRecord()
    renderPanel()
    const classes = screen.getByRole('dialog', { name: 'S-0425' }).className.split(/\s+/u)
    expect(classes).toContain(className)
  })

  it('phone sheet has no height of its own, so top 8 px and bottom 0 bound it to the screen', () => {
    setRecord()
    renderPanel()
    const classes = screen.getByRole('dialog', { name: 'S-0425' }).className.split(/\s+/u)
    expect(classes.filter((name) => /^(@max-\[760px\]\/ws:)?(h|min-h|max-h|height)-/u.test(name))).toEqual([])
    expect(classes).not.toContain('h-full')
  })

  it('carries the grab handle class for the phone sheet', () => {
    setRecord()
    renderPanel()
    const handle = screen.getByRole('dialog', { name: 'S-0425' }).querySelector('span[aria-hidden="true"]') as HTMLElement
    expect(handle.className).toContain('@max-[760px]/ws:block')
    expect(handle.className).not.toMatch(/(^|\s)max-\[760px\]:block/u)
  })
})

describe('record panel create mode', () => {
  // The hook is mocked: a new record has no saved document, only the defaults the form holds.
  function setNew(dirty: boolean) {
    setRecord()
    Object.assign(state.record, { docQuery: { data: undefined, isError: false }, formData: { customer: 'Ama' }, canCreate: true, isDirty: dirty })
  }

  it('opens in edit mode titled as a new record, with Create and no tabs or record actions', () => {
    setNew(true)
    renderPanel({ name: '', creating: true, index: -1, total: 0 })
    expect(screen.getByRole('dialog', { name: 'New sale' })).toBeTruthy()
    expect(screen.getByRole('button', { name: /^Create/ })).toBeTruthy()
    expect(screen.queryByRole('button', { name: /^Save/ })).toBeNull()
    expect(screen.queryByRole('tablist')).toBeNull()
    expect(screen.queryByRole('button', { name: /^Edit/ })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Record payment' })).toBeNull()
  })

  it('hands the hook the creating flag and the callback that switches the panel to the new record', () => {
    setNew(true)
    const onCreated = vi.fn()
    renderPanel({ name: '', creating: true, onCreated, index: -1, total: 0 })
    expect(state.args?.creating).toBe(true)
    expect(state.args?.onCreated).toBe(onCreated)
  })

  it('does not count changes on a new record, where every default is a change', () => {
    setNew(true)
    renderPanel({ name: '', creating: true, index: -1, total: 0 })
    expect(screen.queryByText(/field changed|fields changed/)).toBeNull()
  })

  it('Create runs the save', () => {
    setNew(true)
    const handleSave = state.record.handleSave
    renderPanel({ name: '', creating: true, index: -1, total: 0 })
    fireEvent.click(screen.getByRole('button', { name: /^Create/ }))
    expect(handleSave).toHaveBeenCalled()
  })

  it('Escape closes a new record with nothing typed', () => {
    setNew(false)
    const { onClose } = renderPanel({ name: '', creating: true, index: -1, total: 0 })
    fireEvent.keyDown(window, { key: 'Escape' })
    expect(onClose).toHaveBeenCalled()
  })
})

describe('record panel edit entry, conflicts and errors', () => {
  it('opens in edit mode when the record route asks for it', () => {
    setRecord()
    renderPanel({ startEditing: true })
    expect(screen.getByRole('button', { name: /^Save/ })).toBeTruthy()
  })

  it('shows the conflict review with the latest saved values when the record changed while editing', () => {
    setRecord({ dirty: true })
    Object.assign(state.record, {
      conflictLatest: { customer: 'Ama' },
      collidingFields: [{ fieldname: 'customer', fieldtype: 'Data', label: 'Customer' }],
      formData: { customer: 'Wanjiru' },
    })
    renderPanel({ startEditing: true })
    expect(screen.getByText('This record changed while you were editing')).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Use these values and review' })).toBeTruthy()
  })

  it('shows the save error in the panel body, not only in a toast', () => {
    setRecord({ dirty: true })
    state.record.error = 'Review the highlighted fields before saving this record.'
    renderPanel({ startEditing: true })
    expect(screen.getByText('Review the highlighted fields before saving this record.')).toBeTruthy()
  })
})
