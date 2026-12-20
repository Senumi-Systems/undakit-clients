// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { UndakitApiError } from '@/lib/api/client'
import { pinToDashboard } from '@/lib/api/explore'
import type { DashboardDefinition } from '@/lib/api/insights'
import { PinDialog, type PinDialogProps } from './PinDialog'
import { PIN_LIMIT } from './pin-model'

vi.mock('@/lib/api/explore', () => ({ pinToDashboard: vi.fn() }))

afterEach(() => { cleanup() })

function dashboard(name: string, pins: number): DashboardDefinition {
  const pinned = Array.from({ length: pins }, (_, index) => ({ id: `${name}-${String(index)}`, label: `Tile ${String(index)}`, question: { record_type: 'Widget' } }))
  return { name, label: `${name} board`, default_range: 'today', pinned, tiles: [], charts: [] }
}

function renderDialog(props: Partial<PinDialogProps> & { dashboards: DashboardDefinition[] }) {
  const onClose = vi.fn()
  const onPinned = vi.fn()
  const client = new QueryClient({ defaultOptions: { mutations: { retry: false } } })
  render(
    <QueryClientProvider client={client}>
      <PinDialog initialDashboard={props.dashboards.at(0)?.name ?? ''} initialLabel="Widgets this week" question={{ record_type: 'Widget' }} onClose={onClose} onPinned={onPinned} {...props} />
    </QueryClientProvider>,
  )
  return { onClose, onPinned }
}

describe('PinDialog: the dashboard', () => {
  it.each([
    ['one dashboard: no picker', [dashboard('shop', 0)], false],
    ['more than one: a picker', [dashboard('shop', 0), dashboard('branch', 1)], true],
  ])('%s', (_name, dashboards, picker) => {
    renderDialog({ dashboards })
    expect(screen.queryByLabelText('Dashboard') !== null).toBe(picker)
  })
})

describe('PinDialog: the limit', () => {
  it('explains the limit in words and does not offer Pin at four pins', () => {
    renderDialog({ dashboards: [dashboard('shop', PIN_LIMIT)] })
    expect(screen.getByRole('alert').textContent).toBe('shop board already has 4 pinned tiles. Unpin one there first.')
    expect(screen.getByRole('button', { name: 'Pin to dashboard' }).hasAttribute('disabled')).toBe(true)
  })

  it('pins to the other dashboard when the first is full', () => {
    renderDialog({ dashboards: [dashboard('shop', PIN_LIMIT), dashboard('branch', 0)], initialDashboard: 'branch' })
    expect(screen.getByRole('button', { name: 'Pin to dashboard' }).hasAttribute('disabled')).toBe(false)
  })
})

describe('PinDialog: pinning', () => {
  it('refuses an empty name in words and does not call the Engine', () => {
    vi.mocked(pinToDashboard).mockClear()
    renderDialog({ dashboards: [dashboard('shop', 0)] })
    fireEvent.change(screen.getByLabelText('Tile name'), { target: { value: '  ' } })
    fireEvent.click(screen.getByRole('button', { name: 'Pin to dashboard' }))
    expect(screen.getByRole('alert').textContent).toBe('Give the tile a name.')
    expect(pinToDashboard).not.toHaveBeenCalled()
  })

  it('sends the label and question to the chosen dashboard and reports it', async () => {
    vi.mocked(pinToDashboard).mockResolvedValueOnce({ id: 'p1', label: 'Widgets this week', question: { record_type: 'Widget' } })
    const { onPinned } = renderDialog({ dashboards: [dashboard('shop', 0)] })
    fireEvent.click(screen.getByRole('button', { name: 'Pin to dashboard' }))
    await waitFor(() => { expect(onPinned).toHaveBeenCalledTimes(1) })
    expect(pinToDashboard).toHaveBeenCalledWith('shop', { label: 'Widgets this week', question: { record_type: 'Widget' } })
  })

  it('shows the limit the Engine refused with a stable code', async () => {
    vi.mocked(pinToDashboard).mockRejectedValueOnce(new UndakitApiError('A dashboard holds at most 4 pins.', 'dashboards.pin_limit', 409))
    renderDialog({ dashboards: [dashboard('shop', 0)] })
    fireEvent.click(screen.getByRole('button', { name: 'Pin to dashboard' }))
    expect(await screen.findByText('shop board already has 4 pinned tiles. Unpin one there first.')).toBeTruthy()
  })
})
