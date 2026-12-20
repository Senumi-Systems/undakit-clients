import { describe, expect, it } from 'vitest'
import { userDisplayName } from './initials'

describe('userDisplayName', () => {
  it.each([
    ['full name', { full_name: 'Grace Wanjiku' }, 'Grace Wanjiku'],
    ['full name wins over name and email', { full_name: 'Grace Wanjiku', name: 'gw', email: 'x@y.test' }, 'Grace Wanjiku'],
    ['falls back to name when full name is blank', { full_name: ' ', name: 'kofi mensah' }, 'kofi mensah'],
    ['falls back to the email local part', { email: 'asena.test@example.test' }, 'asena.test'],
    ['nothing to read', {}, ''],
    ['no user', null, ''],
  ])('%s', (_name, user, expected) => {
    expect(userDisplayName(user)).toBe(expected)
  })
})
