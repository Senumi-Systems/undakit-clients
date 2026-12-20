import { describe, expect, it } from 'vitest'
import { isSessionEndingPath } from './session-state'

describe('isSessionEndingPath', () => {
  it.each([
    { path: '/api/v1/modules/sales/queries/list', ends: true },
    { path: '/api/v1/auth/login', ends: false },
    { path: '/api/auth/cloud/handoff', ends: false },
    { path: '/api/console/sites', ends: false },
  ])('$path ends session: $ends', ({ path, ends }) => {
    expect(isSessionEndingPath(path)).toBe(ends)
  })
})
