// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import type { MarketplacePackage } from '@/lib/api/marketplace'
import { ModuleDetail } from './ModuleDetail'

afterEach(() => cleanup())

const base: Omit<MarketplacePackage, 'id' | 'name' | 'version'> = { publisher: 'Test', type: 'template', compatibility: [], manifest_permissions: [], permissions: [], capabilities: [], required_services: [], cleanup: [], security_status: 'reviewed', license: '', review_status: 'published', state: 'published', created_at: '', updated_at: '' }

const withParts: MarketplacePackage = {
  ...base, id: 'shop', name: 'Shop tools', version: '2.0.0', category: 'Stock', summary: 'Shelves and bins.',
  engine_min_version: '1.2.0', requirements: ['Add your organization’s initial records before using this module in daily operations.'],
  components: [
    { release_id: 'r1', name: 'Shelves', summary: 'Stock on shelves', selection: 'required', includes: ['Shelf'] },
    { release_id: 'r2', name: 'Labels', selection: 'optional' },
  ],
}

describe('module detail drawer', () => {
  it('renders nothing while no module is chosen', () => {
    const { container } = render(<ModuleDetail module={null} onClose={() => undefined} />)
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(container.textContent).toBe('')
  })

  it('lists what it adds, what to know first and names everything the install adds', () => {
    render(<ModuleDetail module={withParts} onClose={() => undefined} />)
    const markup = document.body.innerHTML
    expect(screen.getByRole('dialog', { name: 'Shop tools details' })).toBeTruthy()
    expect(screen.getByText('What it adds')).toBeTruthy()
    expect(screen.getByText('Shelves')).toBeTruthy()
    expect(screen.getByText('Optional')).toBeTruthy()
    expect(screen.getByText('Shelf')).toBeTruthy()
    expect(screen.getByText('Add your existing records before using this for day-to-day work.')).toBeTruthy()
    expect(screen.getByText('Installs Shelves, Labels.')).toBeTruthy()
    expect(screen.getByText('Works with Undakit Engine 1.2.0 and later.')).toBeTruthy()
    expect(markup).toContain('Shelves')
  })

  it('keeps Install disabled with the reason, and never offers a fake install', () => {
    render(<ModuleDetail module={withParts} onClose={() => undefined} />)
    expect((screen.getByRole('button', { name: 'Install Shop tools' }) as HTMLButtonElement).disabled).toBe(true)
    expect(screen.getByText('Installing from the store is not available in this workspace yet.')).toBeTruthy()
  })

  it('says when the package lists nothing it adds', () => {
    render(<ModuleDetail module={{ ...withParts, components: [], requirements: [] }} onClose={() => undefined} />)
    expect(screen.getByText('The package does not list what it adds yet.')).toBeTruthy()
    expect(screen.getByText('Installs Shop tools.')).toBeTruthy()
    expect(screen.queryByText('Before you start')).toBeNull()
  })
})
