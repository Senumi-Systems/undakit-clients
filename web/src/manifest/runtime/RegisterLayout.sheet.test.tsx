// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { NEW_SALE_EVENT } from '@/lib/receipt-store'
import { RegisterLayout } from './RegisterLayout'

vi.mock('@/lib/site-settings', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/site-settings')>()),
  useSiteSettings: () => ({ data: { currency: 'KES', currency_precision: 0 } }),
}))

describe('register layout phone sheet', () => {
  afterEach(cleanup)

  it('closes the cart sheet when the next sale starts from the receipt', () => {
    render(<QueryClientProvider client={new QueryClient()}><RegisterLayout main={<p>main</p>} side={<p>side</p>} /></QueryClientProvider>)
    fireEvent.click(screen.getByRole('button', { name: /^Review/ }))
    expect(screen.getByRole('dialog', { name: 'Current sale' })).toBeTruthy()
    act(() => { window.dispatchEvent(new Event(NEW_SALE_EVENT)) })
    expect(screen.queryByRole('dialog')).toBeNull()
  })
})
