import { afterEach, describe, expect, it, vi } from 'vitest'
import { loadRuntimeConfig } from './runtime-config'

describe('runtime config', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('falls back to embedded defaults', () => {
    const cfg = loadRuntimeConfig()
    expect(cfg.apiBaseUrl).toBe('/api')
    expect(cfg.realtimeBaseUrl).toBe('/api/v1/system/realtime')
    expect(cfg.environment).toBe('embedded')
  })

  it('reads injected runtime config from the bootstrap script', () => {
    const doc = {
      getElementById: (id: string) => {
        if (id !== 'undakit-runtime-config') {
          return null
        }
        return {
          tagName: 'SCRIPT',
          textContent: '{"apiBaseUrl":"https://example.test/api","appName":"Standalone Undakit","environment":"standalone","buildVersion":"1.2.3"}',
        }
      },
    }
    vi.stubGlobal('document', doc)
    vi.stubGlobal('window', { __UNDAKIT_UI_CONFIG__: {}, location: { pathname: '/workspace' } })

    const cfg = loadRuntimeConfig()
    expect(cfg.apiBaseUrl).toBe('https://example.test/api')
    expect(cfg.appName).toBe('Standalone Undakit')
    expect(cfg.environment).toBe('standalone')
    expect(cfg.buildVersion).toBe('1.2.3')
  })

  it('scopes relative realtime URLs to a path-based tenant', () => {
    vi.stubGlobal('window', {
      __UNDAKIT_UI_CONFIG__: {},
      location: { pathname: '/s/cake.demo.local/workspace/Cake%20Order' },
    })

    const cfg = loadRuntimeConfig()

    expect(cfg.apiBaseUrl).toBe('/api')
    expect(cfg.realtimeBaseUrl).toBe('/s/cake.demo.local/api/v1/system/realtime')
  })

  it('does not rewrite absolute realtime URLs', () => {
    const doc = {
      getElementById: () => ({
        tagName: 'SCRIPT',
        textContent: '{"realtimeBaseUrl":"https://realtime.example.test/events"}',
      }),
    }
    vi.stubGlobal('document', doc)
    vi.stubGlobal('window', { __UNDAKIT_UI_CONFIG__: {}, location: { pathname: '/s/cake.demo.local/workspace' } })

    expect(loadRuntimeConfig().realtimeBaseUrl).toBe('https://realtime.example.test/events')
  })
})
