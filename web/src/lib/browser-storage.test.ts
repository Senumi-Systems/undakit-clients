import { afterEach, describe, expect, it, vi } from 'vitest'
import { readLocalValue, readSessionValue, writeLocalValue, writeSessionValue } from './browser-storage'

describe('optional browser storage', () => {
  afterEach(() => vi.unstubAllGlobals())

  it('returns safe fallbacks when storage access is denied', () => {
    vi.stubGlobal('window', {
      get localStorage() { throw new Error('denied') },
      get sessionStorage() { throw new Error('denied') },
    })
    expect(readLocalValue('tenant')).toBeNull()
    expect(readSessionValue('shift')).toBeNull()
    expect(writeSessionValue('shift', 'active')).toBe(false)
    expect(writeLocalValue('ws-phone-table', '1')).toBe(false)
  })
})
