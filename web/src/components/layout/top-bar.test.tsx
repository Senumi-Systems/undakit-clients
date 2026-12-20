// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { createMemoryHistory, createRootRoute, createRoute, createRouter, RouterProvider } from '@tanstack/react-router'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { useAuthStore } from '@/lib/auth-store'
import { useUIStore } from '@/lib/ui-store'
import { navigationQueryKey } from '@/lib/api/system'
import { recordDoctypeVisit } from '@/lib/recent-doctypes'
import type { CurrentUser, NavigationConfig } from '@/types/api'
import { RootLayout } from './RootLayout'
import { catalogWith } from './insights-fixtures'

const mocks = vi.hoisted(() => ({ catalog: vi.fn(), explore: vi.fn(), navigation: undefined as unknown }))
vi.mock('@/lib/api/system', async (original) => ({ ...await original<typeof import('@/lib/api/system')>(), fetchApplicationCatalog: mocks.catalog, fetchNavigation: () => Promise.resolve(mocks.navigation), fetchDoctypes: vi.fn().mockResolvedValue([]) }))
vi.mock('@/lib/api/explore', async (original) => ({ ...await original<typeof import('@/lib/api/explore')>(), fetchExploreCatalog: mocks.explore }))
vi.mock('@/lib/api/client', async (original) => ({ ...await original<typeof import('@/lib/api/client')>(), api: { get: vi.fn().mockResolvedValue([]), post: vi.fn(), put: vi.fn(), delete: vi.fn() } }))

afterEach(() => {
  cleanup()
  mocks.catalog.mockReset()
  mocks.explore.mockReset()
  useUIStore.setState({ topMenu: null, shortcutsOpen: false, sidebarOpen: false })
})

const user: CurrentUser = { name: 'asena', email: 'asena@example.test', full_name: 'Asena Test', roles: [] }
const navigation = { modules: [], views: [], branding: { app_name: 'Shop', primary_color: '#000' }, user, admin_capabilities: [] } as unknown as NavigationConfig

/** The phone bar's burger is the last "Open menu" button; the desktop bar's comes first. */
function openPhoneMenu() {
  const burgers = screen.getAllByRole('button', { name: 'Open menu' })
  fireEvent.click(burgers[burgers.length - 1]!)
}

async function mountLayout(nav: NavigationConfig = navigation, who: CurrentUser = user) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: Infinity } } })
  mocks.navigation = nav
  client.setQueryData(navigationQueryKey(), nav)
  client.setQueryData(['page-manifests'], [])
  mocks.catalog.mockResolvedValue({ ...catalogWith([]), business_scope: { kind: 'tenant', tenant_id: 'tenant-1' }, allowed_entity_choices: [] })
  mocks.explore.mockResolvedValue([])
  useAuthStore.setState({ user: who, isAuthenticated: true })
  const root = createRootRoute({ component: RootLayout })
  const workspace = createRoute({ getParentRoute: () => root, path: '/workspace', component: () => null })
  const router = createRouter({ routeTree: root.addChildren([workspace]), history: createMemoryHistory({ initialEntries: ['/workspace'] }) })
  render(<QueryClientProvider client={client}><RouterProvider router={router} /></QueryClientProvider>)
  // Desktop and phone bars both mount the avatar; CSS decides which one shows.
  return (await screen.findAllByRole('button', { name: /^Account menu, signed in as / }, { timeout: 5000 }))[0]
}

describe('top bar', () => {
  it('shows the account menu with Theme (System included), row density and Sign out, and no Ask Kori entry point', async () => {
    const avatar = await mountLayout()
    expect(screen.queryByRole('button', { name: /Ask Kori/i })).toBeNull()

    fireEvent.click(avatar)
    const menu = screen.getByRole('menu', { name: 'Account' })
    const theme = within(menu).getByRole('radiogroup', { name: 'Theme' })
    expect(within(theme).getAllByRole('radio').map((radio) => radio.textContent)).toEqual(['Light', 'Dark', 'System'])
    expect(within(menu).getByRole('radiogroup', { name: 'Row density' })).toBeTruthy()
    expect(within(menu).getByRole('menuitem', { name: /Sign out/ })).toBeTruthy()
    expect(within(menu).queryByRole('menuitem', { name: /Log out/ })).toBeNull()
  })

  it('theme radio sets the preference and the account menu opens the shortcuts dialog', async () => {
    const avatar = await mountLayout()
    fireEvent.click(avatar)
    fireEvent.click(within(screen.getByRole('radiogroup', { name: 'Theme' })).getByRole('radio', { name: 'System' }))
    expect(screen.getByRole('radio', { name: 'System' }).getAttribute('aria-checked')).toBe('true')

    fireEvent.click(within(screen.getByRole('menu', { name: 'Account' })).getByRole('menuitem', { name: /Keyboard shortcuts/ }))
    expect(screen.getByRole('dialog', { name: 'Keyboard shortcuts' })).toBeTruthy()
  })

  it('switcher lists the current workspace as the checked row and has no settings item', async () => {
    await mountLayout()
    fireEvent.click(screen.getAllByRole('button', { name: /^Switch workspace, now / })[0])
    const menu = screen.getByRole('menu', { name: 'Workspaces' })
    const row = within(menu).getByRole('menuitemradio')
    expect(row.getAttribute('aria-checked')).toBe('true')
    expect(within(menu).queryByRole('menuitem', { name: /Workspace settings/ })).toBeNull()
  })

  it('shows the command trigger with Ctrl K in the top bar and a phone search icon', async () => {
    await mountLayout()
    const trigger = screen.getByRole('button', { name: 'Search or run a command' })
    expect(within(trigger).getByText('Ctrl')).toBeTruthy()
    expect(within(trigger).getByText('K')).toBeTruthy()
    expect(screen.getAllByRole('button', { name: 'Search' }).length).toBeGreaterThan(0)
    // The trigger no longer lives in the sidebar.
    expect(screen.getAllByRole('button', { name: 'Search or run a command' })).toHaveLength(1)
  })

  it('opens the command dialog from the trigger and from Ctrl K', async () => {
    await mountLayout()
    fireEvent.click(screen.getByRole('button', { name: 'Search or run a command' }))
    const dialog = screen.getByRole('dialog', { name: 'Go to a record or screen' })
    expect(within(dialog).getByPlaceholderText('Type a page, a name, or what you want to do')).toBeTruthy()
    expect(within(dialog).getByRole('listbox')).toBeTruthy()

    fireEvent.keyDown(window, { key: 'k', ctrlKey: true })
    expect(screen.getByRole('dialog', { name: 'Go to a record or screen' })).toBeTruthy()
  })

  it('the command palette lists recent record types under Recent and the screens under Pages', async () => {
    recordDoctypeVisit({ name: 'Invoice', label: 'Invoice' })
    await mountLayout()
    fireEvent.click(screen.getByRole('button', { name: 'Search or run a command' }))
    const dialog = screen.getByRole('dialog', { name: 'Go to a record or screen' })
    expect(within(within(dialog).getByRole('group', { name: 'Recent' })).getByRole('option', { name: /Invoice/ })).toBeTruthy()
    expect(within(dialog).queryByRole('group', { name: 'Records' })).toBeNull()
    localStorage.clear()
  })

  it('breadcrumb leads with a slash and bolds the page', async () => {
    await mountLayout()
    const crumb = screen.getByRole('navigation', { name: 'Breadcrumb' })
    expect(crumb.textContent).toBe('/Home')
    expect(within(crumb).getByText('Home').className).toContain('font-semibold')
  })

  it('phone header shows the workspace switcher beside the menu, not the page title', async () => {
    await mountLayout()
    // One switcher per header: the desktop bar and the phone bar both mount it; CSS shows one.
    expect(screen.getAllByRole('button', { name: /^Switch workspace, now / })).toHaveLength(2)
  })

  it('help dialog lists Ctrl K and opens from the header button and from a bare ? key', async () => {
    await mountLayout()
    fireEvent.click(screen.getByRole('button', { name: 'Keyboard shortcuts' }))
    const dialog = screen.getByRole('dialog', { name: 'Keyboard shortcuts' })
    expect(within(dialog).getByText('Ctrl K')).toBeTruthy()
    fireEvent.keyDown(dialog, { key: 'Escape' })
    cleanup()
    await mountLayout()

    fireEvent.keyDown(window, { key: '?', shiftKey: true })
    expect(screen.getByRole('dialog', { name: 'Keyboard shortcuts' })).toBeTruthy()
  })

  it('the workspace switcher chevron is hidden at phone width', async () => {
    await mountLayout()
    for (const switcher of screen.getAllByRole('button', { name: /Switch workspace/ })) {
      expect(switcher.querySelector('svg')?.getAttribute('class')).toContain('@max-[760px]/app:hidden')
    }
  })

  it('menu drawer has the workspace switcher, search, the Menu groups and the profile footer', async () => {
    await mountLayout()
    openPhoneMenu()
    const sheet = screen.getByRole('navigation', { name: 'Menu' })
    expect(within(sheet).getByRole('button', { name: /Workspace/, expanded: undefined })).toBeTruthy()
    expect(within(sheet).getByRole('button', { name: 'Close menu' })).toBeTruthy()
    expect(within(sheet).getByRole('button', { name: /Search pages and records/ })).toBeTruthy()
    const menu = sheet
    expect(within(menu).queryByRole('link', { name: 'Home' })).toBeNull()
    expect(within(sheet).getByRole('button', { name: /Theme and sign out/ })).toBeTruthy()
  })

  it('menu drawer shows Settings and Add modules only to administrators', async () => {
    await mountLayout({ ...navigation, admin_capabilities: ['settings'] } as unknown as NavigationConfig)
    openPhoneMenu()
    const menu = screen.getByRole('navigation', { name: 'Menu' })
    expect(within(menu).getByRole('link', { name: 'Settings' })).toBeTruthy()
    expect(within(menu).getByRole('link', { name: 'Add modules' })).toBeTruthy()
  })

  it('a bare ? key typed into a field does not open the shortcuts dialog', async () => {
    await mountLayout()
    const field = document.createElement('input')
    document.body.appendChild(field)
    fireEvent.keyDown(field, { key: '?' })
    expect(screen.queryByRole('dialog', { name: 'Keyboard shortcuts' })).toBeNull()
    field.remove()
  })

  it('the account menu has no scope or connection rows, and the drawer footer opens it without them', async () => {
    await mountLayout()
    openPhoneMenu()
    const sheet = screen.getByRole('navigation', { name: 'Menu' })
    // The drawer's profile footer opens the account menu.
    fireEvent.click(within(sheet).getByRole('button', { name: /Theme and sign out/ }))
    const menu = screen.getByRole('menu', { name: 'Account' })
    expect(within(menu).queryByText('Scope')).toBeNull()
    expect(within(menu).queryByText('Connection')).toBeNull()
    expect(within(menu).queryByRole('combobox', { name: 'Business scope' })).toBeNull()
  })

  it('the account menu runs Theme, Rows, profile, shortcuts, sign out, in that order', async () => {
    const avatar = await mountLayout()
    fireEvent.click(avatar)
    const text = screen.getByRole('menu', { name: 'Account' }).textContent ?? ''
    const order = ['Theme', 'Rows', 'Your profile and settings', 'Keyboard shortcuts', 'Sign out'].map((label) => text.indexOf(label))
    expect(order.every((index) => index >= 0)).toBe(true)
    expect([...order].sort((a, b) => a - b)).toEqual(order)
  })

  it('the header shortcuts button uses the keyboard icon', async () => {
    await mountLayout()
    const button = screen.getByRole('button', { name: 'Keyboard shortcuts' })
    expect(button.querySelector('.lucide-keyboard')).not.toBeNull()
    expect(button.querySelector('.lucide-circle-help')).toBeNull()
  })
  it('account menu header is one row: avatar, name and email, then the role pill on the right', async () => {
    const avatar = await mountLayout(navigation, { ...user, roles: ['manager'] })
    fireEvent.click(avatar)
    const menu = screen.getByRole('menu', { name: 'Account' })
    const pill = within(menu).getByText('Manager')
    const row = pill.parentElement as HTMLElement
    expect(row.className).toContain('flex items-center gap-3')
    expect(row.lastElementChild).toBe(pill)
    expect(within(row).getByText('Asena Test')).toBeTruthy()
    expect(within(row).getByText('asena@example.test')).toBeTruthy()
  })

  it('the signed-in person keeps the accent colour in the bar, account menu and drawer', async () => {
    const avatar = await mountLayout(navigation, { ...user, full_name: 'Grace Wanjiku' })
    expect(avatar.querySelector('span')?.className).toContain('bg-ws-accent')
    fireEvent.click(avatar)
    const menu = screen.getByRole('menu', { name: 'Account' })
    expect(within(menu).getByText('GW').className).toContain('bg-ws-accent')
  })

  it('the drawer footer avatar for the signed-in person is the accent colour', async () => {
    await mountLayout(navigation, { ...user, full_name: 'Grace Wanjiku' })
    openPhoneMenu()
    const sheet = screen.getByRole('navigation', { name: 'Menu' })
    expect(within(sheet).getByText('GW').className).toContain('bg-ws-accent')
  })

  it('initials use the full name everywhere: account avatar and drawer footer show AT', async () => {
    const avatar = await mountLayout()
    expect(avatar.textContent).toBe('AT')
    openPhoneMenu()
    const sheet = screen.getByRole('navigation', { name: 'Menu' })
    expect(within(sheet).getByText('AT')).toBeTruthy()
  })

  it('opening the menu drawer focuses its first control, the workspace switcher', async () => {
    await mountLayout()
    openPhoneMenu()
    const sheet = screen.getByRole('navigation', { name: 'Menu' })
    await waitFor(() => expect(document.activeElement).toBe(within(sheet).getAllByRole('button')[0]))
    expect(document.activeElement?.getAttribute('aria-haspopup')).toBe('menu')
  })

  it('the switcher is a popover under its trigger, labelled Workspaces, with the current workspace ticked', async () => {
    await mountLayout()
    fireEvent.click(screen.getAllByRole('button', { name: /Switch workspace/ })[0]!)
    const menu = screen.getByRole('menu', { name: 'Workspaces' })
    const current = within(menu).getByRole('menuitemradio', { name: /Workspace|Shop/ })
    expect(current.getAttribute('aria-checked')).toBe('true')
    expect(screen.getAllByRole('button', { name: /Switch workspace/ })[0]!.getAttribute('aria-expanded')).toBe('true')
  })
})
