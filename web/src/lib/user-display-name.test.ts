import { describe, expect, it } from 'vitest'
import { userDisplayName } from './user-display-name'

describe('userDisplayName', () => {
  it.each([
    [{ full_name: 'Amina Otieno', email: 'amina@example.com' }, 'Amina Otieno'],
    [{ full_name: '  ', email: 'amina@example.com' }, 'amina@example.com'],
    [{ full_name: '', email: '' }, undefined],
    [undefined, undefined],
  ])('%o -> %s', (entry, want) => {
    expect(userDisplayName(entry)).toBe(want)
  })
})
