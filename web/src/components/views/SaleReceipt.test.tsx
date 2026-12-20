// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import type { ReceiptSnapshot } from '@/lib/receipt-store'
import { useAuthStore } from '@/lib/auth-store'
import type { CurrentUser } from '@/types/api'
import SaleReceipt from './SaleReceipt'

vi.mock('@/lib/tenant-experience', () => ({
  useTenantExperience: () => ({ branding: { app_name: 'Mama Njeri Duka' } }),
}))

vi.mock('@/lib/site-settings', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/site-settings')>()),
  useSiteSettings: () => ({ data: { currency: 'KES', currency_precision: 0 } }),
}))

const at = new Date(2026, 10, 16, 12, 4).toISOString()
const receipt: ReceiptSnapshot = {
  operationRef: 'mod~cap~record', executionId: 'exec-1', reference: 'S-0429', total: '985', change: '515', at,
  lines: [{ label: 'Unga 2 kg', quantity: 2, amount: '460' }, { label: 'Milk 500 ml', quantity: 3, amount: '195' }],
  payments: [{ method: 'Cash', amount: '985' }],
}

describe('sale receipt on screen', () => {
  afterEach(cleanup)

  it('shows the paid line, sale number, 24-hour time, lines, total, payments and change', () => {
    render(<SaleReceipt receipt={receipt} onDone={vi.fn()} />)

    expect(screen.getByText(/^Paid/).textContent).toMatch(/^Paid\. Give KES\s515 change\.$/)
    expect(screen.getByText('S-0429')).toBeTruthy()
    expect(screen.getByText('16/11/2026 12:04')).toBeTruthy()
    expect(screen.getByText('2 x Unga 2 kg')).toBeTruthy()
    expect(screen.getByText('3 x Milk 500 ml')).toBeTruthy()
    expect(screen.getByTestId('receipt-total').textContent).toMatch(/985/)
    expect(screen.getByText('CASH')).toBeTruthy()
    expect(screen.getByTestId('tender-change').textContent).toMatch(/515/)
  })

  it('has no print action, and New sale is the focused primary button', () => {
    render(<SaleReceipt receipt={receipt} onDone={vi.fn()} />)

    expect(screen.queryByRole('button', { name: /print/i })).toBeNull()
    expect(screen.getByRole('button', { name: 'New sale' })).toBe(document.activeElement)
    expect(screen.getByRole('button', { name: 'New sale' }).querySelector('kbd')).toBeNull()
  })

  it.each([
    ['exact payment', '0', /^Paid\. Give KES\s0 change\.$/, false],
    ['cash with change', '515', /^Paid\. Give KES\s515 change\.$/, true],
  ])('words the banner for %s', (_name, change, banner, changeLine) => {
    render(<SaleReceipt receipt={{ ...receipt, change }} onDone={vi.fn()} />)

    expect(screen.getByText(/^Paid/).textContent).toMatch(banner)
    expect(screen.queryByTestId('tender-change') !== null).toBe(changeLine)
  })

  it('starts the next sale on N, and on no other key', () => {
    const onDone = vi.fn()
    render(<SaleReceipt receipt={receipt} onDone={onDone} />)
    fireEvent.keyDown(document.body, { key: 'Enter' })
    fireEvent.keyDown(document.body, { key: 'Escape' })
    expect(onDone).not.toHaveBeenCalled()
    fireEvent.keyDown(document.body, { key: 'n' })
    expect(onDone).toHaveBeenCalledTimes(1)
  })

  it('shows the shop name, the cashier by display name, plain amounts, the cash handed over and the change', () => {
    useAuthStore.setState({ user: { name: 'amina.wanjiru', full_name: 'Amina Wanjiru', email: '', roles: [] } as CurrentUser })
    render(<SaleReceipt receipt={receipt} onDone={vi.fn()} />)

    expect(screen.getByText('Mama Njeri Duka')).toBeTruthy()
    expect(screen.getByText('Served by Amina Wanjiru')).toBeTruthy()
    expect(screen.queryByText(/amina\.wanjiru/)).toBeNull()
    expect(screen.getByText('460')).toBeTruthy()
    expect(screen.getByText('CASH').parentElement?.textContent).toMatch(/^CASH1[,.]?500$/)
    expect(screen.getByTestId('tender-change').textContent).toMatch(/^515$/)
    expect(screen.getByText('CHANGE').parentElement?.textContent).toMatch(/^CHANGE515$/)
    useAuthStore.setState({ user: null })
  })

  it('leaves Enter to a focused control', () => {
    const onDone = vi.fn()
    render(<SaleReceipt receipt={receipt} onDone={onDone} />)
    fireEvent.keyDown(screen.getByRole('button', { name: 'New sale' }), { key: 'Enter' })
    expect(onDone).not.toHaveBeenCalled()
  })
})
