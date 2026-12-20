import { describe, expect, it } from 'vitest'
import { resolveCloudApiBase } from './cloud-api-base'

describe('resolveCloudApiBase', () => {
  it.each([undefined, '', '   '])('keeps an absent Cloud URL same-origin (%s)', (configured) => {
    expect(resolveCloudApiBase(configured)).toBe('')
  })

  it.each([
    ['https://cloud.example.test/', 'https://cloud.example.test'],
    ['  /cloud-proxy/// ', '/cloud-proxy'],
  ])('normalizes an explicitly configured Cloud URL', (configured, expected) => {
    expect(resolveCloudApiBase(configured)).toBe(expected)
  })
})
