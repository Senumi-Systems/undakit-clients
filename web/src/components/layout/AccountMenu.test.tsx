// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { createMemoryHistory, createRootRoute, createRouter, Outlet, RouterProvider } from '@tanstack/react-router'
import { afterEach, describe, expect, it } from 'vitest'
import { useUIStore } from '@/lib/ui-store'
import { AccountMenu } from './TopBarChrome'

afterEach(() => {
  cleanup()
  useUIStore.setState({ topMenu: null })
})

async function renderOpenAccountMenu() {
  useUIStore.setState({ topMenu: 'account' })
  const router = createRouter({ routeTree: createRootRoute({ component: () => <><AccountMenu placement="desktop" /><Outlet /></> }), history: createMemoryHistory({ initialEntries: ['/'] }) })
  render(<RouterProvider router={router} />)
  await screen.findByRole('menu', { name: 'Account' })
}

describe('account menu segmented controls', () => {
  it('the value column is a 72 px label column with 10 px and 8 px gaps', async () => {
    await renderOpenAccountMenu()
    const grid = screen.getByRole('radiogroup', { name: 'Theme' }).parentElement
    expect(grid?.className).toContain('grid-cols-[72px_1fr]')
    expect(grid?.className).toContain('gap-x-2.5')
    expect(grid?.className).toContain('gap-y-2')
  })

  it.each(['Theme', 'Row density'])('the %s group fills the value column with equal segments', async (label) => {
    await renderOpenAccountMenu()
    const group = screen.getByRole('radiogroup', { name: label })
    expect(group.className).toContain('flex')
    expect(group.className).toContain('w-full')
    const segments = screen.getAllByRole('radio').filter((radio) => radio.parentElement === group)
    expect(segments.length).toBeGreaterThan(1)
    for (const segment of segments) expect(segment.className).toContain('flex-1')
  })
})

describe('account menu as a popover', () => {
  it('Escape closes it and returns focus to the avatar button', async () => {
    useUIStore.setState({ topMenu: 'account' })
    await renderOpenAccountMenu()
    const menu = screen.getByRole('menu', { name: 'Account' })
    fireEvent.keyDown(menu, { key: 'Escape' })
    expect(screen.queryByRole('menu', { name: 'Account' })).toBeNull()
    expect(document.activeElement?.getAttribute('aria-label')).toMatch(/^Account menu, signed in as/)
  })

  it('the avatar reports aria-expanded and its popover is labelled Account', async () => {
    await renderOpenAccountMenu()
    const avatar = screen.getByRole('button', { name: /^Account menu, signed in as/ })
    expect(avatar.getAttribute('aria-expanded')).toBe('true')
    expect(avatar.getAttribute('aria-haspopup')).toBe('menu')
  })
})

