import { afterEach, describe, expect, it, vi } from 'vitest'
import { onRecordsWritten, recordsWritten } from './record-writes'

describe('record writes', () => {
  afterEach(() => onRecordsWritten(null))

  it('tells the listener after a write', () => {
    const listener = vi.fn()
    onRecordsWritten(listener)
    recordsWritten()
    expect(listener).toHaveBeenCalledTimes(1)
  })

  it('does nothing when nobody listens', () => {
    expect(() => recordsWritten()).not.toThrow()
  })
})
