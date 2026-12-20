import { afterEach, describe, expect, it, vi } from 'vitest'

vi.mock('./client', () => ({ api: { post: vi.fn(), get: vi.fn(), put: vi.fn(), delete: vi.fn() } }))

import { executeViewAction } from './page-manifests'
import { onRecordsWritten } from '../record-writes'

describe('view actions', () => {
  afterEach(() => { onRecordsWritten(null); vi.clearAllMocks() })

  it('mark cached records stale after they succeed, so stock shown elsewhere is read again', async () => {
    const { api } = await import('./client')
    vi.mocked(api.post).mockResolvedValueOnce({ ok: true })
    const listener = vi.fn()
    onRecordsWritten(listener)
    await executeViewAction('complete', { view: 'pos', component: 'payments', context: {} })
    expect(listener).toHaveBeenCalledTimes(1)
  })

  it('leave the cache alone when the action fails', async () => {
    const { api } = await import('./client')
    vi.mocked(api.post).mockRejectedValueOnce(new Error('refused'))
    const listener = vi.fn()
    onRecordsWritten(listener)
    await expect(executeViewAction('complete', { view: 'pos', component: 'payments', context: {} })).rejects.toThrow('refused')
    expect(listener).not.toHaveBeenCalled()
  })
})
