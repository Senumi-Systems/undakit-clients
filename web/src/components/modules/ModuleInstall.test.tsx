// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { MarketplacePackage } from '@/lib/api/marketplace'
import { ModuleDetail, type ModuleDetailInstall } from './ModuleDetail'

afterEach(() => cleanup())

const shop: MarketplacePackage = {
  id: 'shop', name: 'Payroll', version: '1.0.0', type: 'template', publisher: 'Test', category: 'People',
  compatibility: [], manifest_permissions: [], permissions: [], capabilities: [], required_services: [], cleanup: [],
  security_status: 'reviewed', license: '', review_status: 'published', state: 'published', created_at: '', updated_at: '',
  components: [{ release_id: 'r1', name: 'Staff', selection: 'required' }],
}

function open(install?: ModuleDetailInstall) {
  return render(<ModuleDetail module={shop} onClose={() => undefined} install={install} />)
}

describe('module install states', () => {
  const blocked: Array<[string, ModuleDetailInstall, string, string]> = [
    ['available with no handler stays disabled and says why', { state: { kind: 'available' } }, 'Install Payroll', 'Installing from the store is not available in this workspace yet.'],
    ['needs another names what it adds too', { state: { kind: 'needs-another', missing: ['Books'] } }, 'Install Payroll and Books', 'Installing Payroll also installs Books.'],
    ['failed offers a retry and says it did not finish', { state: { kind: 'failed' } }, 'Try again', 'Install didn’t finish.'],
    ['not-owner names the owner and asks with a reason', { state: { kind: 'not-owner' } }, 'Ask the owner to install it', 'Only the owner can install modules.'],
  ]
  it.each(blocked)('%s', (_name, install, buttonName, text) => {
    open(install)
    const button = screen.getByRole('button', { name: buttonName }) as HTMLButtonElement
    expect(button.disabled).toBe(true)
    expect(screen.getByText(text)).toBeTruthy()
  })

  const handled: Array<[string, ModuleDetailInstall, string, keyof ModuleDetailInstall]> = [
    ['install', { state: { kind: 'available' } }, 'Install Payroll', 'onInstall'],
    ['retry', { state: { kind: 'failed' } }, 'Try again', 'onRetry'],
    ['ask', { state: { kind: 'not-owner' } }, 'Ask the owner to install it', 'onAsk'],
  ]
  it.each(handled)('%s calls its handler once when provided', (_name, install, buttonName, handler) => {
    const handle = vi.fn()
    open({ ...install, [handler]: handle })
    const button = screen.getByRole('button', { name: buttonName }) as HTMLButtonElement
    expect(button.disabled).toBe(false)
    fireEvent.click(button)
    expect(handle).toHaveBeenCalledTimes(1)
  })

  it('shows progress and the steps while installing, with no install button', () => {
    open({ state: { kind: 'installing', steps: ['Checking what it needs', 'Adding tables and fields', 'Done'], done: 1 } })
    expect(screen.getByText('Installing Payroll')).toBeTruthy()
    expect(screen.getByText('Adding tables and fields')).toBeTruthy()
    expect(screen.queryByRole('button', { name: /Install/ })).toBeNull()
  })

  it('confirms an installed module without an install action', () => {
    open({ state: { kind: 'installed' } })
    expect(screen.getByText('Payroll is installed.')).toBeTruthy()
    expect(screen.queryByRole('button', { name: /Install/ })).toBeNull()
  })
})
