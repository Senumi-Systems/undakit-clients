import { describe, expect, it } from 'vitest'
import { applyRoleToUsers, describeRoleResult, type RoleResult } from './bulk-roles'
import type { User } from '@/lib/api/system'

const person = (name: string, roles: string[], full_name = `Person ${name}`): User => ({ name, email: `${name}@duka.co.ke`, full_name, roles, enabled: true, created: '', modified: '' })

const recorder = (fail: Record<string, string> = {}) => {
  const calls: { name: string; roles: string[] }[] = []
  const update = (name: string, data: { roles: string[] }) => {
    calls.push({ name, roles: data.roles })
    const message = fail[name]
    return message ? Promise.reject(new Error(message)) : Promise.resolve()
  }
  return { calls, update }
}

describe('applyRoleToUsers', () => {
  it.each([
    { name: 'add keeps other roles', users: [person('a', ['Stock'])], role: 'Cashier', mode: 'add' as const, calls: [{ name: 'a', roles: ['Stock', 'Cashier'] }], changed: ['a'], skipped: [] },
    { name: 'add skips people who already have it', users: [person('a', ['Cashier'])], role: 'Cashier', mode: 'add' as const, calls: [], changed: [], skipped: ['a'] },
    { name: 'remove keeps other roles', users: [person('a', ['Cashier', 'Stock'])], role: 'Cashier', mode: 'remove' as const, calls: [{ name: 'a', roles: ['Stock'] }], changed: ['a'], skipped: [] },
    { name: 'remove skips people without it', users: [person('a', ['Stock'])], role: 'Cashier', mode: 'remove' as const, calls: [], changed: [], skipped: ['a'] },
    { name: 'mixed batch', users: [person('a', []), person('b', ['Cashier'])], role: 'Cashier', mode: 'add' as const, calls: [{ name: 'a', roles: ['Cashier'] }], changed: ['a'], skipped: ['b'] },
  ])('$name', async ({ users, role, mode, calls, changed, skipped }) => {
    const rec = recorder()
    const result = await applyRoleToUsers({ users, role, mode, update: rec.update })
    expect(rec.calls).toEqual(calls)
    expect(result).toEqual({ changed, skipped, failed: [] })
  })

  it('never removes Administrator from the signed-in user, but does from others', async () => {
    const rec = recorder()
    const users = [person('me', ['Administrator', 'Stock']), person('other', ['Administrator'])]
    const result = await applyRoleToUsers({ users, role: 'Administrator', mode: 'remove', self: 'me', update: rec.update })
    expect(rec.calls).toEqual([{ name: 'other', roles: [] }])
    expect(result.skipped).toEqual(['me'])
  })

  it('keeps partial failures and reports them with a display label', async () => {
    const rec = recorder({ b: 'Role list is locked' })
    const users = [person('a', []), person('b', [], 'Peter Otieno')]
    const result = await applyRoleToUsers({ users, role: 'Cashier', mode: 'add', update: rec.update })
    expect(result.changed).toEqual(['a'])
    expect(result.failed).toEqual([{ name: 'b', label: 'Peter Otieno', message: 'Role list is locked' }])
  })
})

describe('describeRoleResult', () => {
  const ok = (changed: string[]): RoleResult => ({ changed, skipped: [], failed: [] })
  it.each([
    { name: 'add three', result: ok(['a', 'b', 'c']), role: 'Cashier', mode: 'add' as const, text: 'Added Cashier to 3 people.' },
    { name: 'remove two', result: ok(['a', 'b']), role: 'Cashier', mode: 'remove' as const, text: 'Removed Cashier from 2 people.' },
    { name: 'add one', result: ok(['a']), role: 'Cashier', mode: 'add' as const, text: 'Added Cashier to 1 person.' },
    { name: 'nothing to do', result: { changed: [], skipped: ['a'], failed: [] }, role: 'Cashier', mode: 'add' as const, text: 'No one needed changing.' },
    { name: 'partial', result: { changed: ['a', 'b'], skipped: [], failed: [{ name: 'c', label: 'Peter Otieno', message: 'Nope' }] }, role: 'Cashier', mode: 'add' as const, text: "Updated 2 of 3. Couldn't update Peter Otieno: Nope." },
    { name: 'self admin guard', result: { changed: [], skipped: ['me'], failed: [] }, role: 'Administrator', mode: 'remove' as const, text: "You can't remove Administrator from your own account." },
  ])('$name', ({ result, role, mode, text }) => {
    expect(describeRoleResult(result, role, mode)).toBe(text)
  })
})
