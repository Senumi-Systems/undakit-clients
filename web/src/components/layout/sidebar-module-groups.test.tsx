// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { createMemoryHistory, createRootRoute, createRouter, RouterProvider } from '@tanstack/react-router'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import type { ModuleGroup, NavigationConfig } from '@/types/api'
import { navigationQueryKey } from '@/lib/api/system'
import { useUIStore } from '@/lib/ui-store'
import { Sidebar } from './Sidebar'
import { KeyboardShortcutsButton, KeyboardShortcutsDialog } from './TopBarChrome'

const doctype = (name: string) => ({ name, resource_name: name.toLowerCase(), label: name, is_child: false })
const pos: ModuleGroup = { module: 'POS', label: 'POS', doctypes: ['Register', 'Sale'].map(doctype) }
const stock: ModuleGroup = { module: 'Inventory', label: 'Inventory', doctypes: ['Item', 'Location'].map(doctype) }
const ledger: ModuleGroup = { module: 'Books', label: 'Books', doctypes: ['Ledger'].map(doctype) }

const navigation = (modules: ModuleGroup[]) => ({
  modules, views: [], branding: { app_name: 'Shop', primary_color: '#000' },
  user: { name: 'u', full_name: 'U', email: 'u@x', roles: [] }, admin_capabilities: [],
}) as unknown as NavigationConfig

function mount(modules: ModuleGroup[], path = '/') {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  client.setQueryData(navigationQueryKey(), navigation(modules))
  client.setQueryData(['page-manifests'], [])
  const router = createRouter({
    routeTree: createRootRoute({ component: () => <><Sidebar modulesOverride={modules} /><input aria-label="Search records" /><textarea aria-label="Notes" /><div contentEditable aria-label="Draft" /></> }),
    history: createMemoryHistory({ initialEntries: [path] }),
  })
  render(<QueryClientProvider client={client}><RouterProvider router={router} /></QueryClientProvider>)
  return screen.findByRole('navigation', {}, { timeout: 5000 })
}

// Host-based sites key their open state by host; path-based sites by the /s/:site segment.
const groupsKey = (site = window.location.host) => `undakit-module-groups:${site}`
const header = (name: string) => screen.queryByRole('button', { name: new RegExp(`^${name}`) })
const isExpanded = (name: string) => header(name)?.getAttribute('aria-expanded')

beforeEach(() => {
  useUIStore.setState({ sidebarCollapsed: false, moduleGroupOpen: {} })
  window.localStorage.clear()
  Object.defineProperty(window, 'matchMedia', {
    configurable: true,
    writable: true,
    value: (query: string) => ({ matches: true, media: query, addEventListener: () => undefined, removeEventListener: () => undefined }),
  })
})

afterEach(() => {
  cleanup()
  Reflect.deleteProperty(window, 'matchMedia')
})

describe('module groups open independently', () => {
  it('two modules toggle on their own headers, and every group starts open', async () => {
    await mount([pos, stock])
    expect(isExpanded('POS')).toBe('true')
    expect(isExpanded('Inventory')).toBe('true')
    expect(screen.getByRole('link', { name: 'Sale' })).toBeTruthy()
    expect(screen.getByRole('link', { name: 'Item' })).toBeTruthy()

    fireEvent.click(screen.getByRole('button', { name: 'POS' }))
    expect(isExpanded('POS')).toBe('false')
    expect(isExpanded('Inventory')).toBe('true')
    expect(screen.queryByRole('link', { name: 'Sale' })).toBeNull()
    expect(screen.getByRole('link', { name: 'Item' })).toBeTruthy()

    fireEvent.click(screen.getByRole('button', { name: 'Inventory' }))
    expect(isExpanded('POS')).toBe('false')
    expect(isExpanded('Inventory')).toBe('false')
    expect(useUIStore.getState().moduleGroupOpen).toEqual({ 'module:POS': false, 'module:Inventory': false })
  })

  it.each([
    ['home route, nothing stored: open', '/', undefined, 'true'],
    ['route inside POS, nothing stored: open', '/workspace/sale', undefined, 'true'],
    ['route inside POS, but the user closed it', '/workspace/sale', { 'module:POS': false }, 'false'],
    ['route elsewhere, but the user opened POS', '/workspace/item', { 'module:POS': true }, 'true'],
  ])('POS group default: %s', async (_name, path, stored, expected) => {
    if (stored) useUIStore.setState({ moduleGroupOpen: stored })
    await mount([pos, stock], path)
    expect(isExpanded('POS')).toBe(expected)
  })

  it('persists the open state per module id', async () => {
    await mount([pos, stock])
    fireEvent.click(screen.getByRole('button', { name: 'Inventory' }))
    expect(JSON.parse(window.localStorage.getItem(groupsKey()) ?? '{}')).toEqual({ 'module:Inventory': false })
  })

  it('keeps each path-based site its own open state', async () => {
    window.history.pushState({}, '', '/s/shop/workspace')
    try {
      await mount([pos, stock])
      fireEvent.click(screen.getByRole('button', { name: 'Inventory' }))
      expect(JSON.parse(window.localStorage.getItem('undakit-module-groups:shop') ?? '{}')).toEqual({ 'module:Inventory': false })
      expect(window.localStorage.getItem(groupsKey())).toBeNull()
    } finally {
      window.history.pushState({}, '', '/')
    }
  })
})

describe('route opens its own module', () => {
  const selling: ModuleGroup = { module: 'Selling', label: 'Selling', doctypes: [{ name: 'Customer', label: 'Customer', is_child: false }, doctype('Quotation')] as ModuleGroup['doctypes'] }

  it.each([
    ['route to a page in Selling, nothing stored', '/workspace/Customer', 'true'],
    ['route to a page in Inventory, nothing stored', '/workspace/Item', 'true'],
  ])('%s', async (_name, path, expected) => {
    expect(window.localStorage.getItem(groupsKey())).toBeNull()
    await mount([selling, stock, ledger], path)
    expect(isExpanded('Selling')).toBe(expected)
  })
})

describe('module pages and headers', () => {
  // One module alone is the flat list, so each case pairs the module with a second one.
  it.each([
    ['one-page module', [ledger, stock], 'Ledger', 'Books'],
    ['two-page module', [stock, ledger], 'Item', 'Inventory'],
  ])('%s: page %s, header %s', async (_name, modules, page, headerName) => {
    await mount(modules, '/')
    expect(header(headerName)?.getAttribute('aria-expanded')).toBe('true')
    expect(screen.getByRole('link', { name: page })).toBeTruthy()
  })

  it('a single-page module renders its page under its own header, never under the group above', async () => {
    await mount([ledger, stock])
    const page = screen.getByRole('link', { name: 'Ledger' })
    expect(page.getAttribute('href')).toBe('/workspace/ledger')
    const books = header('Books')
    expect(books?.getAttribute('aria-expanded')).toBe('true')
    expect(header('Inventory')?.getAttribute('aria-expanded')).toBe('true')
    const content = document.getElementById(books?.getAttribute('aria-controls') ?? '')
    expect(within(content ?? document.body).getByRole('link', { name: 'Ledger' })).toBeTruthy()
  })

  it('collapsed rail shows page icons only, no headers, and keeps the tooltip label', async () => {
    useUIStore.setState({ sidebarCollapsed: true })
    await mount([pos, stock])
    expect(screen.queryByRole('button', { name: 'POS' })).toBeNull()
    expect(document.querySelectorAll('button[aria-controls]')).toHaveLength(0)
    for (const name of ['Register', 'Sale', 'Item', 'Location']) {
      expect(screen.getByRole('link', { name }).getAttribute('aria-label')).toBe(name)
    }
  })
})

describe('[ collapses the sidebar', () => {
  it.each([
    ['page body', () => document.body, true],
    ['text input', () => screen.getByRole('textbox', { name: 'Search records' }), false],
    ['textarea', () => screen.getByRole('textbox', { name: 'Notes' }), false],
    ['contenteditable', () => screen.getByLabelText('Draft'), false],
  ])('on %s: collapses %s', async (_name, target, collapses) => {
    await mount([pos, stock])
    fireEvent.keyDown(target(), { key: '[' })
    expect(useUIStore.getState().sidebarCollapsed).toBe(collapses)
  })

  it.each([
    ['ctrl', { ctrlKey: true }],
    ['meta', { metaKey: true }],
    ['alt', { altKey: true }],
  ])('ignores %s chords', async (_name, modifiers) => {
    await mount([pos, stock])
    fireEvent.keyDown(window, { key: '[', ...modifiers })
    expect(useUIStore.getState().sidebarCollapsed).toBe(false)
  })

  it('toggles back when pressed again', async () => {
    await mount([pos, stock])
    fireEvent.keyDown(window, { key: '[' })
    fireEvent.keyDown(window, { key: '[' })
    expect(useUIStore.getState().sidebarCollapsed).toBe(false)
  })
})

describe('sidebar overflow and help', () => {
  it('lists every module with no More modules toggle', async () => {
    const many = Array.from({ length: 10 }, (_, index) => ({ module: `Module${index}`, label: `Module ${index}`, doctypes: [doctype(`Item${index}`), doctype(`Other${index}`)] }) as ModuleGroup)
    await mount(many)
    await screen.findByRole('button', { name: 'Module 9' })
    expect(screen.queryByText(/More modules/)).toBeNull()
    expect(document.querySelectorAll('button[aria-controls]')).toHaveLength(10)
  })

  it('the nav area scrolls with its scrollbar hidden', async () => {
    await mount([pos, stock])
    const nav = screen.getByRole('navigation')
    expect(nav.className).toContain('overflow-y-auto')
    expect(nav.className).toContain('[scrollbar-width:none]')
    expect(nav.className).toContain('[&::-webkit-scrollbar]:hidden')
  })

  it('the shortcuts help lists [', () => {
    render(<><KeyboardShortcutsButton /><KeyboardShortcutsDialog /></>)
    fireEvent.click(screen.getByRole('button', { name: 'Keyboard shortcuts' }))
    const dialog = screen.getByRole('dialog', { name: 'Keyboard shortcuts' })
    expect(within(dialog).getByText('[')).toBeTruthy()
    expect(within(dialog).getByText('Collapse or expand the sidebar')).toBeTruthy()
  })
})

describe('no Data heading: module headers are the only labels', () => {
  const childOnly: ModuleGroup = { module: 'Hidden', label: 'Hidden', doctypes: [{ name: 'Line', resource_name: 'line', label: 'Line', is_child: true }] }

  it.each([
    ['a module with pages', [stock, ledger]],
    ['a module with pages next to one with none', [childOnly, stock]],
    ['only modules with no sidebar pages', [childOnly]],
  ])('%s: no Data heading', async (_name, modules) => {
    await mount(modules, '/')
    expect(screen.queryByText('Data')).toBeNull()
  })
})
