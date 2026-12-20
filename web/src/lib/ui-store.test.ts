import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

describe('theme persistence failures', () => {
  let classes: Set<string>
  let setItem: ReturnType<typeof vi.fn>

  beforeEach(() => {
    classes = new Set()
    setItem = vi.fn(() => { throw new Error('storage denied') })
    vi.stubGlobal('window', {
      localStorage: {
        getItem: vi.fn(() => { throw new Error('storage denied') }),
        setItem,
      },
      matchMedia: vi.fn(() => ({ matches: true })),
    })
    vi.stubGlobal('document', {
      documentElement: { classList: { toggle: (name: string, enabled: boolean) => enabled ? classes.add(name) : classes.delete(name) }, dataset: {} },
    })
  })

  afterEach(() => {
    vi.unstubAllGlobals()
    vi.resetModules()
  })

  it('loads with system theme and keeps session theme when storage is blocked', async () => {
    const { useUIStore } = await import('./ui-store')
    expect(useUIStore.getState().theme).toBe('dark')
    expect(() => useUIStore.getState().setTheme('light')).not.toThrow()
    expect(useUIStore.getState().theme).toBe('light')
    expect(classes.has('dark')).toBe(false)
    expect(setItem).toHaveBeenCalledWith('undakit-theme', 'light')
  })
})

describe('theme preference and density', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
    vi.resetModules()
  })

  it.each([
    ['light', 'light', false],
    ['dark', 'dark', true],
    ['system', 'dark', true],
  ])('preference %s resolves to %s', async (preference, resolved, dark) => {
    const classes = new Set<string>()
    vi.stubGlobal('window', {
      localStorage: { getItem: vi.fn(() => preference), setItem: vi.fn() },
      matchMedia: vi.fn(() => ({ matches: true })),
    })
    vi.stubGlobal('document', { documentElement: { classList: { toggle: (name: string, on: boolean) => on ? classes.add(name) : classes.delete(name) }, dataset: {} } })
    const { useUIStore } = await import('./ui-store')
    expect(useUIStore.getState().themePreference).toBe(preference)
    expect(useUIStore.getState().theme).toBe(resolved)
    expect(classes.has('dark')).toBe(dark)
  })

  it('persists density on the device and marks the document', async () => {
    const setItem = vi.fn()
    const dataset: Record<string, string> = {}
    vi.stubGlobal('window', { localStorage: { getItem: vi.fn(() => null), setItem }, matchMedia: vi.fn(() => ({ matches: false })) })
    vi.stubGlobal('document', { documentElement: { classList: { toggle: vi.fn() }, dataset } })
    const { useUIStore } = await import('./ui-store')
    expect(useUIStore.getState().density).toBe('comfortable')
    useUIStore.getState().setDensity('compact')
    expect(setItem).toHaveBeenCalledWith('undakit-density', 'compact')
    expect(dataset.density).toBe('compact')
    expect(useUIStore.getState().density).toBe('compact')
  })
})

