import { describe, expect, it } from 'vitest'
import { resolveUserDirectoryLabel } from './DataTable'

describe('record table user labels', () => {
  it('renders the same human-readable name used by the picker', () => {
    expect(resolveUserDirectoryLabel('user-1', [
      { name: 'user-1', full_name: 'Alice Example', email: 'alice@example.test' },
    ])).toBe('Alice Example')
  })

  it('does not expose opaque identifiers when the user is unavailable', () => {
    expect(resolveUserDirectoryLabel('user-1', [])).toBe('Workspace user unavailable')
  })
})
