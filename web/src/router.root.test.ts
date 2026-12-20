// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'

// The router reads the site prefix from window.location when it is imported,
// so each case sets the URL before loading the module fresh.
async function resolveAt(path: string) {
  window.history.replaceState({}, '', path)
  vi.resetModules()
  const { router } = await import('./router')
  await router.load()
  return window.location.pathname
}

afterEach(() => {
  window.history.replaceState({}, '', '/')
})

describe('site root', () => {
  it.each([
    ['/', '/workspace'],
    ['/s/acme/', '/s/acme/workspace'],
  ])('resolves %s to the workspace home', async (from, expected) => {
    expect(await resolveAt(from)).toBe(expected)
    // Loading the whole router is slow when the suite runs in parallel.
  }, 30_000)
})

describe('retired analytics pages', () => {
  it.each([
    ['/workspace/reports', '/workspace/insights'],
    ['/workspace/admin/analytics', '/workspace/insights'],
  ])('redirects %s to Insights', async (from, expected) => {
    expect(await resolveAt(from)).toBe(expected)
  }, 30_000)
})
