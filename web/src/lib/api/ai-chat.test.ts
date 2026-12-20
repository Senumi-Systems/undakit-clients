import { afterEach, describe, expect, it, vi } from 'vitest'
import { api } from './client'
import { cancelAIRun, listAIRuns, newRunId, sendAIChatMessage } from './ai-chat'

afterEach(() => vi.restoreAllMocks())

describe('newRunId', () => {
  it('makes a 26-character Crockford ULID', () => {
    for (let i = 0; i < 20; i++) expect(newRunId()).toMatch(/^[0-9A-HJKMNP-TV-Z]{26}$/)
  })

  it('starts with the 48-bit millisecond time, so ids sort by creation', () => {
    expect(newRunId(0).slice(0, 10)).toBe('0000000000')
    const earlier = newRunId(1_700_000_000_000)
    const later = newRunId(1_700_000_000_001)
    expect(earlier.slice(0, 10)).not.toBe(later.slice(0, 10))
    expect(earlier < later).toBe(true)
  })

  it('differs between calls in the same millisecond', () => {
    expect(newRunId(1_700_000_000_000)).not.toBe(newRunId(1_700_000_000_000))
  })
})

describe('run API helpers', () => {
  it('sends the run id with the chat turn', async () => {
    const post = vi.spyOn(api, 'post').mockResolvedValue({ reply: 'ok' })
    const signal = new AbortController().signal
    await sendAIChatMessage('hi', { pathname: '/x' }, { runId: 'RUN', signal })
    expect(post).toHaveBeenCalledWith('/api/v1/ai/chat', { message: 'hi', context: { pathname: '/x' }, run_id: 'RUN' }, signal)
  })

  it('cancels a run by id', async () => {
    const post = vi.spyOn(api, 'post').mockResolvedValue({ run_id: 'RUN', status: 'cancelled' })
    await cancelAIRun('RUN')
    expect(post).toHaveBeenCalledWith('/api/v1/ai/runs/RUN/cancel')
  })

  it.each([
    { name: 'with a total', meta: { total: 3 }, total: 3 },
    { name: 'without a total (no runs)', meta: undefined, total: 0 },
  ])('lists runs and reads the total from meta: $name', async ({ meta, total }) => {
    vi.spyOn(api, 'getEnvelope').mockResolvedValue({ data: [], meta })
    await expect(listAIRuns({ limit: 50 })).resolves.toEqual({ runs: [], total })
  })
})
