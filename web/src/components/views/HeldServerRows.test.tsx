// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { resetCartMemory } from '@/lib/cart-store'
import { toast, TILL_CONFIRM_TOAST_MS } from '@/components/ui/toast'
import { HeldScreen } from './HeldCarts'

const till = vi.hoisted(() => ({ recall: vi.fn(async () => false), rename: vi.fn(async () => false) }))
vi.mock('@/lib/till-held', () => ({
  useTillHeld: () => ({
    entries: [{ id: 'server:S-0425', createdAt: Date.UTC(2026, 10, 18, 4, 55), name: '07:55 AM', heldBy: 'Joseph K.', saleNo: 'S-0425', items: [], total: '590', fromServer: true }],
    current: undefined,
    recall: till.recall,
    rename: till.rename,
    remove: vi.fn(),
    remoteReady: true,
  }),
}))
vi.mock('@/lib/till-session', () => ({ useTillSession: () => null }))
vi.mock('@/lib/business-catalog-context', () => ({ useBusinessCatalog: () => ({ business_scope: { tenant_id: 't1', kind: 'tenant' } }) }))
vi.mock('@/lib/auth-store', () => ({ useAuthStore: (select: (state: unknown) => unknown) => select({ user: { name: 'joseph.k', full_name: 'Joseph K.' } }) }))
vi.mock('@/lib/api/system', () => ({ navigationQueryKey: () => ['navigation', '/s/acme'] }))

// The message shown when an Engine-only held sale cannot be read for recall or rename.
const LOAD_FAILED = 'Couldn’t load this held sale. Check the connection and try again.'

beforeEach(() => { vi.stubGlobal('localStorage', { getItem: () => null, setItem: () => undefined, removeItem: () => undefined }) })
afterEach(() => { cleanup(); resetCartMemory(); vi.unstubAllGlobals(); vi.restoreAllMocks() })

function listScene() {
  render(<QueryClientProvider client={new QueryClient()}><HeldScreen money={(value) => `KES ${value}`} onBack={vi.fn()} /></QueryClientProvider>)
}

describe('Engine-only held sales', () => {
  it('toasts plainly when the lines cannot be read for recall', async () => {
    const show = vi.spyOn(toast, 'show')
    listScene()
    fireEvent.click(screen.getByRole('button', { name: 'Recall 07:55 AM' }))
    await waitFor(() => expect(show).toHaveBeenCalled())
    expect(till.recall).toHaveBeenCalled()
    expect(show).toHaveBeenCalledWith({ message: LOAD_FAILED, durationMs: TILL_CONFIRM_TOAST_MS })
  })

  it('toasts plainly when the rename cannot be saved', async () => {
    const show = vi.spyOn(toast, 'show')
    listScene()
    fireEvent.click(screen.getByRole('button', { name: 'Rename 07:55 AM' }))
    fireEvent.change(screen.getByRole('textbox', { name: 'Name' }), { target: { value: 'Mama Wambui' } })
    fireEvent.submit(screen.getByRole('textbox', { name: 'Name' }).closest('form') as HTMLFormElement)
    await waitFor(() => expect(show).toHaveBeenCalled())
    expect(show).toHaveBeenCalledWith({ message: LOAD_FAILED, durationMs: TILL_CONFIRM_TOAST_MS })
  })
})
