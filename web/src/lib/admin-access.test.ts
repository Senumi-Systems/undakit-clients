import { describe, expect, it } from 'vitest'
import { hasAdminAccess, isAdminOnlyPath } from './admin-access'

describe('hasAdminAccess', () => {
  it.each([
    ['no navigation yet', undefined, false],
    ['empty capabilities (an actor who administers nothing)', { admin_capabilities: [] }, false],
    ['capabilities missing from an older Engine', {} as { admin_capabilities: string[] }, false],
    ['any advertised capability', { admin_capabilities: ['users'] }, true],
    ['the full administrator set', { admin_capabilities: ['doctypes', 'permissions', 'users'] }, true],
  ])('%s', (_name, navigation, expected) => {
    expect(hasAdminAccess(navigation)).toBe(expected)
  })
})

describe('isAdminOnlyPath', () => {
  it.each([
    ['/workspace/settings', true],
    ['/workspace/settings/team', true],
    ['/workspace/admin/users', true],
    ['/workspace/admin/doctypes/sale', true],
    ['/workspace/admin/page-manifests', true],
    ['/workspace/admin/marketplace', false],
    ['/workspace/sale', false],
    ['/workspace/settingsfoo', false],
    ['/workspace', false],
  ])('%s -> %s', (pathname, expected) => {
    expect(isAdminOnlyPath(pathname)).toBe(expected)
  })
})
