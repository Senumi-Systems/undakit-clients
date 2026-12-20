import { describe, expect, it, vi } from 'vitest'
import { createBlankPageManifest } from '../schema/page'
import { createGeneratedRevision } from './generated-page'
import { loadGeneratedHistory, loadGeneratedRevision, saveGeneratedRevision } from './generated-page-store'

const tenant = { tenantId: 'store-test', theme: 'zinc' as const, allowedComponents: ['franken_card'] as const }
const fallback = { ...createBlankPageManifest(), metadata: { ...createBlankPageManifest().metadata, name: 'Fallback' } }

describe('generated page store', () => {
  it('persists and restores a tenant-scoped revision', () => {
    const storage = new Map<string, string>()
    vi.stubGlobal('window', { localStorage: { getItem: (key: string) => storage.get(key) ?? null, setItem: (key: string, value: string) => storage.set(key, value) } })
    const revision = createGeneratedRevision({ ...createBlankPageManifest(), metadata: { ...createBlankPageManifest().metadata, name: 'Stored' } }, tenant, 3)
    saveGeneratedRevision(revision)
    expect(loadGeneratedRevision(tenant, fallback)).toEqual(revision)
    expect(loadGeneratedHistory(tenant.tenantId)).toEqual([revision])
    vi.unstubAllGlobals()
  })

  it('reads the previous split-key format and writes the next save as one atomic value', () => {
    const revision = createGeneratedRevision({ ...createBlankPageManifest(), metadata: { ...createBlankPageManifest().metadata, name: 'Legacy' } }, tenant, 2)
    const storage = new Map<string, string>([
      ['undakit.generated-page.v1.store-test', JSON.stringify(revision)],
      ['undakit.generated-page.v1.store-test.history', JSON.stringify([revision])],
    ])
    vi.stubGlobal('window', { localStorage: { getItem: (key: string) => storage.get(key) ?? null, setItem: (key: string, value: string) => storage.set(key, value) } })

    const nextRevision = { ...revision, revision: 3, updatedAt: new Date().toISOString() }
    saveGeneratedRevision(nextRevision)

    expect(loadGeneratedRevision(tenant, fallback)).toEqual(nextRevision)
    expect(loadGeneratedHistory(tenant.tenantId)).toEqual([nextRevision, revision])
    expect(storage.has('undakit.generated-page.v1.store-test')).toBe(true)
    vi.unstubAllGlobals()
  })

  it('leaves the previous revision and history intact when the atomic write fails', () => {
    const previous = createGeneratedRevision({ ...createBlankPageManifest(), metadata: { ...createBlankPageManifest().metadata, name: 'Previous' } }, tenant, 1)
    const storage = new Map<string, string>([
      ['undakit.generated-page.v2.store-test', JSON.stringify({ revision: previous, history: [previous] })],
    ])
    const localStorage = {
      getItem: (key: string) => storage.get(key) ?? null,
      setItem: () => { throw new DOMException('quota exceeded', 'QuotaExceededError') },
    }
    vi.stubGlobal('window', { localStorage })

    const attempted = { ...previous, revision: 2 }
    expect(() => saveGeneratedRevision(attempted)).toThrow('quota exceeded')
    expect(loadGeneratedRevision(tenant, fallback)).toEqual(previous)
    expect(loadGeneratedHistory(tenant.tenantId)).toEqual([previous])
    vi.unstubAllGlobals()
  })

  it('falls back safely when browser storage is unavailable or invalid', () => {
    vi.stubGlobal('window', undefined)
    const revision = loadGeneratedRevision(tenant, fallback)
    expect(revision.revision).toBe(1)
    vi.unstubAllGlobals()
  })
})
