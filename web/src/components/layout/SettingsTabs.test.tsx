// @vitest-environment jsdom
import { cleanup, render, screen, within } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { createMemoryHistory, createRootRoute, createRouter, RouterProvider } from '@tanstack/react-router'
import { afterEach, describe, expect, it } from 'vitest'
import { navigationQueryKey } from '@/lib/api/system'
import type { ReactNode } from 'react'
import type { NavigationConfig } from '@/types/api'
import { PageHeader } from './PageFrame'
import { SettingsShell, SettingsTabs } from './SettingsTabs'

afterEach(cleanup)
// jsdom has no layout; the list scrolls the open link into view on mount.
Element.prototype.scrollIntoView = () => {}

function renderWith(path: string, capabilities: string[], component: () => ReactNode) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: Infinity } } })
  client.setQueryData(navigationQueryKey(), { modules: [], admin_capabilities: capabilities, user: { name: 'u', roles: [] } } as unknown as NavigationConfig)
  const router = createRouter({ routeTree: createRootRoute({ component }), history: createMemoryHistory({ initialEntries: [path] }) })
  render(<QueryClientProvider client={client}><RouterProvider router={router} /></QueryClientProvider>)
}

async function renderAt(path: string, capabilities: string[]) {
  renderWith(path, capabilities, SettingsTabs)
  return screen.findByRole('navigation', { name: 'Settings' })
}

describe('settings list', () => {
  it('groups the sections under their drawn headings', async () => {
    const nav = await renderAt('/workspace/settings', ['permissions', 'users', 'extensions', 'doctypes', 'agents'])
    for (const heading of ['Workspace', 'Account', 'Data', 'Assistant']) expect(within(nav).getByText(heading)).toBeTruthy()
    expect(within(nav).getByRole('link', { name: 'Team' })).toBeTruthy()
  })

  it('marks the open page with aria-current and no other link', async () => {
    const nav = await renderAt('/workspace/admin/users', ['users', 'permissions'])
    const current = within(nav).getAllByRole('link').filter((link) => link.getAttribute('aria-current') === 'page')
    expect(current.map((link) => link.textContent)).toEqual(['Team'])
  })

  it('omits a group whose sections are all capability-gated', async () => {
    const nav = await renderAt('/workspace/settings', [])
    expect(within(nav).queryByText('Assistant')).toBeNull()
  })

  it('does not scroll sideways on the desktop list', async () => {
    const nav = await renderAt('/workspace/settings', [])
    expect(nav.className).not.toContain('overflow')
    expect(nav.className).toContain('w-60')
  })
})

describe('settings list on a phone', () => {
  afterEach(() => { window.innerWidth = 1024 })

  it('shows the list as the first screen with full-width rows and General linking to ?section=general', async () => {
    window.innerWidth = 390
    const nav = await renderAt('/workspace/settings', ['permissions', 'users'])
    expect(within(nav).getByRole('heading', { name: 'Settings' })).toBeTruthy()
    expect(within(nav).getByRole('link', { name: 'General' }).getAttribute('href')).toBe('/workspace/settings?section=general')
    expect(within(nav).getByRole('link', { name: 'Team' }).className).toContain('min-h-12')
  })

  it('marks the open page on the list with aria-current', async () => {
    window.innerWidth = 390
    const nav = await renderAt('/workspace/settings', ['users'])
    const current = within(nav).getAllByRole('link').filter((link) => link.getAttribute('aria-current') === 'page')
    expect(current.map((link) => link.textContent)).toEqual(['General'])
  })
})

async function renderShellAt(path: string, capabilities: string[]) {
  renderWith(path, capabilities, () => <SettingsShell><p>Page body</p></SettingsShell>)
  await screen.findByRole('navigation', { name: 'Settings' }).catch(() => undefined)
  return screen
}

describe('settings shell', () => {
  afterEach(() => { window.innerWidth = 1024 })

  it('desktop: one panel with the open row current and the section label and description above the page', async () => {
    const view = await renderShellAt('/workspace/admin/users', ['users'])
    const nav = view.getByRole('navigation', { name: 'Settings' })
    expect(within(nav).getAllByRole('link').find((link) => link.getAttribute('aria-current') === 'page')?.textContent).toBe('Team')
    expect(view.getByRole('heading', { level: 2, name: 'Team' })).toBeTruthy()
    expect(view.getByText('Who can sign in, and invitations.')).toBeTruthy()
    expect(view.getByRole('region', { name: 'Settings content' }).textContent).toContain('Page body')
  })

  it('phone: the list is the first screen at /workspace/settings and the page body is not shown', async () => {
    window.innerWidth = 390
    const view = await renderShellAt('/workspace/settings', ['users'])
    expect(view.getByRole('navigation', { name: 'Settings' })).toBeTruthy()
    expect(view.queryByText('Page body')).toBeNull()
  })

  it('phone: General with ?section=general shows the page under a back button to all settings', async () => {
    window.innerWidth = 390
    const view = await renderShellAt('/workspace/settings?section=general', ['users'])
    expect(view.queryByRole('navigation', { name: 'Settings' })).toBeNull()
    expect(view.getByRole('button', { name: 'All settings' })).toBeTruthy()
    expect(view.getByRole('heading', { level: 2, name: 'General' })).toBeTruthy()
    expect(view.getByText('Page body')).toBeTruthy()
  })

  it('phone: any other section shows the back button, the label, and the description', async () => {
    window.innerWidth = 390
    const view = await renderShellAt('/workspace/admin/users', ['users'])
    expect(view.getByRole('button', { name: 'All settings' })).toBeTruthy()
    expect(view.getByRole('heading', { level: 2, name: 'Team' })).toBeTruthy()
    expect(view.getByText('Page body')).toBeTruthy()
  })
})

describe('page actions in the settings header', () => {
  afterEach(() => { window.innerWidth = 1024 })

  it('portals a page PageHeader action into the shell header beside the section title', async () => {
    renderWith('/workspace/admin/users', ['users'], () => (
      <SettingsShell>
        <PageHeader title="Team" actions={<button type="button">Invite member</button>} />
      </SettingsShell>
    ))
    const header = (await screen.findByRole('heading', { level: 2, name: 'Team' })).closest('header') as HTMLElement
    const action = await screen.findByRole('button', { name: 'Invite member' })
    expect(header.contains(action)).toBe(true)
    expect(header.querySelector('.undakit-settings-header-actions')?.contains(action)).toBe(true)
  })

  it('renders the actions inline when the page is not inside settings', async () => {
    renderWith('/workspace/admin/users', ['users'], () => (
      <PageHeader title="Scripts" actions={<button type="button">New script</button>} />
    ))
    const action = await screen.findByRole('button', { name: 'New script' })
    expect(action.parentElement?.className).toContain('undakit-page-actions')
  })
})
