import { afterEach, describe, expect, it, vi } from 'vitest'
import { getSitePrefix, sitePath } from './basepath'

describe('tenant path helpers', () => {
  afterEach(() => vi.unstubAllGlobals())

  it('keeps workspace navigation inside the current tenant path', () => {
    vi.stubGlobal('window', {
      location: { pathname: '/s/clientele/workspace' },
    })

    expect(getSitePrefix()).toBe('/s/clientele')
    expect(sitePath('/workspace/onboarding')).toBe('/s/clientele/workspace/onboarding')
  })

  it('keeps host-routed workspace paths unchanged', () => {
    vi.stubGlobal('window', {
      location: { pathname: '/workspace' },
    })

    expect(sitePath('/workspace/onboarding')).toBe('/workspace/onboarding')
  })
})
