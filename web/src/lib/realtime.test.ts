import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { QueryClient } from '@tanstack/react-query'
import { extractInvalidationKey, mapRealtimeInvalidation, attachRealtimeInvalidation, describeRealtimeState, invalidateWorkspaceProjections } from './realtime'

describe('realtime invalidation', () => {
  beforeEach(() => {
    vi.useRealTimers()
  })

  afterEach(() => {
    delete (globalThis as any).window
    delete (globalThis as any).WebSocket
    delete (globalThis as any).EventSource
    delete (globalThis as any).navigator
    vi.restoreAllMocks()
  })

  it('maps doctypes to page and list invalidations', () => {
    expect(mapRealtimeInvalidation({ type: 'change', doctype: 'Sales Order' })).toEqual([
      { queryKey: ['view-data', 'Sales Order', true] },
      { queryKey: ['view-data', 'Sales Order', false] },
      { queryKey: ['resource', 'Sales Order'] },
      { queryKey: ['manifest-resource'] },
      { queryKey: ['analytics', 'insights', 'Sales Order'] },
      { queryKey: ['analytics', 'report'] },
      { queryKey: ['navigation'] },
      { queryKey: ['page-manifest', '/workspace/Sales Order', undefined] },
      { queryKey: ['page-manifests'] },
    ])
  })

  it('re-reads configured screens when a page changes', () => {
    expect(mapRealtimeInvalidation({ type: 'change', resource: 'page:/Sale' })).toEqual([
      { queryKey: ['page-manifest', '/Sale', undefined] },
      { queryKey: ['configured-screen'] },
    ])
  })

  it('derives operation invalidation keys', () => {
    expect(extractInvalidationKey({ type: 'change', operation_id: 'op-123' })).toBe('operation:op-123')
  })

  it('invalidates request projections without trusting or projecting event payload details', () => {
    expect(mapRealtimeInvalidation({
      type: 'undakit.request.responded',
      payload: { title: 'private title', comment: 'private decision' },
    })).toEqual([{ queryKey: ['requests'] }])
    expect(mapRealtimeInvalidation({
      type: 'change',
      operation: 'notification',
      payload: { request_id: 'req-123', event_id: 'evt-123', recipient: 'private-user' },
    })).toEqual([{ queryKey: ['requests'] }])
    expect(mapRealtimeInvalidation({
      type: 'change',
      operation: 'notification',
      payload: { title: 'unrelated notification' },
    })).toEqual([])
  })

  it('maps realtime connection states to typed live-page labels', () => {
    expect(describeRealtimeState({ state: 'connecting' })).toEqual({
      label: 'Connecting',
      tone: 'outline',
      detail: 'Live updates are connecting',
    })
    expect(describeRealtimeState({ state: 'connected', detail: 'ok' })).toEqual({
      label: 'Live',
      tone: 'default',
      detail: 'ok',
    })
    expect(describeRealtimeState({ state: 'offline' })).toEqual({
      label: 'Offline',
      tone: 'secondary',
      detail: 'Live updates are offline',
    })
  })

  it('transitions through offline and reconnecting states from browser events', () => {
    const states: Array<{ state: string; detail?: string }> = []
    const queryClient = { invalidateQueries: vi.fn() } as any

    const listeners = new Map<string, Set<(event: Event) => void>>()
    const fakeWindow = {
      setTimeout,
      clearTimeout,
      addEventListener(type: string, handler: (event: Event) => void) {
        const set = listeners.get(type) ?? new Set()
        set.add(handler)
        listeners.set(type, set)
      },
      removeEventListener(type: string, handler: (event: Event) => void) {
        listeners.get(type)?.delete(handler)
      },
      dispatchEvent(event: Event) {
        listeners.get(event.type)?.forEach((handler) => handler(event))
        return true
      },
    }

    ;(globalThis as any).window = fakeWindow
    ;(globalThis as any).WebSocket = vi.fn().mockImplementation(function (this: any) {
      this.readyState = 0
      this.close = vi.fn()
    })
    ;(globalThis as any).EventSource = class { close() {} }
    ;(globalThis as any).navigator = { onLine: true }

    const cleanup = attachRealtimeInvalidation('/api/v1/system/realtime', queryClient, (state) => {
      states.push(state)
    })

    listeners.get('offline')?.forEach((handler) => handler(new Event('offline')))
    listeners.get('online')?.forEach((handler) => handler(new Event('online')))

    expect(states).toEqual([
      { state: 'connecting' },
      { state: 'offline', detail: 'Browser offline' },
      { state: 'reconnecting', detail: 'Network restored' },
    ])

    cleanup()
  })

  it('invalidates live-page data and emits notifications for change events', () => {
    const states: Array<{ state: string; detail?: string }> = []
    const queryClient = { invalidateQueries: vi.fn() } as any
    const listeners = new Map<string, Set<(event: Event) => void>>()
    const notifications: any[] = []
    const fakeWindow = {
      setTimeout,
      clearTimeout,
      addEventListener(type: string, handler: (event: Event) => void) {
        const set = listeners.get(type) ?? new Set()
        set.add(handler)
        listeners.set(type, set)
      },
      removeEventListener(type: string, handler: (event: Event) => void) {
        listeners.get(type)?.delete(handler)
      },
      dispatchEvent(event: Event) {
        if (event.type === 'undakit:realtime-notification') {
          notifications.push((event as CustomEvent).detail)
        }
        listeners.get(event.type)?.forEach((handler) => handler(event))
        return true
      },
    }

    ;(globalThis as any).window = fakeWindow
    ;(globalThis as any).WebSocket = vi.fn().mockImplementation(function (this: any) {
      this.readyState = 0
      this.close = vi.fn()
    })
    ;(globalThis as any).EventSource = class { close() {} }
    ;(globalThis as any).navigator = { onLine: true }

    const cleanup = attachRealtimeInvalidation('/api/v1/system/realtime', queryClient, (state) => {
      states.push(state)
    })

    const payload = {
      type: 'change',
      doctype: 'Sales Order',
      doc_name: 'SO-0001',
      operation_id: 'op-123',
      occurred_at: '2026-08-27T00:00:00.000Z',
    }
    const socket = (globalThis.WebSocket as any).mock.instances[0]
    socket.onmessage?.({ data: JSON.stringify(payload) })
    socket.onmessage?.({ data: JSON.stringify({
      type: 'undakit.request.responded',
      payload: { title: 'private request title', comment: 'private decision' },
    }) })
    socket.onmessage?.({ data: JSON.stringify({
      id: 'inbox-event-1',
      type: 'change',
      operation: 'notification',
      payload: { request_id: 'req-123', event_id: 'evt-123', recipient: 'private-user' },
    }) })

    expect(queryClient.invalidateQueries).toHaveBeenCalledWith({ queryKey: ['view-data', 'Sales Order', true] })
    expect(queryClient.invalidateQueries).toHaveBeenCalledWith({ queryKey: ['requests'] })
    expect(queryClient.invalidateQueries).toHaveBeenCalledWith({ queryKey: ['view-data', 'Sales Order', false] })
    expect(queryClient.invalidateQueries).toHaveBeenCalledWith({ queryKey: ['resource', 'Sales Order'] })
    expect(queryClient.invalidateQueries).toHaveBeenCalledWith({ queryKey: ['manifest-resource'] })
    expect(queryClient.invalidateQueries).toHaveBeenCalledWith({ queryKey: ['page-manifest', '/workspace/Sales Order', undefined] })
    expect(queryClient.invalidateQueries).toHaveBeenCalledWith({ queryKey: ['page-manifests'] })
    expect(notifications[0]).toMatchObject({
      type: 'notification',
      title: 'Sales Order updated',
      message: 'Sales Order SO-0001 changed',
      action: { label: 'Open record type', href: '/workspace/Sales%20Order' },
    })
    expect(notifications).toHaveLength(1)
    expect(states[0]).toEqual({ state: 'connecting' })
    expect(states.at(-1)).toMatchObject({ state: 'connected' })

    cleanup()
  })

  it('deduplicates identified events across transports', () => {
    const queryClient = { invalidateQueries: vi.fn() } as any
    const listeners = new Map<string, Set<(event: Event) => void>>()
    const notifications: any[] = []
    const fakeWindow = {
      setTimeout,
      clearTimeout,
      addEventListener(type: string, handler: (event: Event) => void) {
        const set = listeners.get(type) ?? new Set()
        set.add(handler)
        listeners.set(type, set)
      },
      removeEventListener(type: string, handler: (event: Event) => void) { listeners.get(type)?.delete(handler) },
      dispatchEvent(event: Event) {
        if (event.type === 'undakit:realtime-notification') notifications.push((event as CustomEvent).detail)
        return true
      },
    }
    ;(globalThis as any).window = fakeWindow
    ;(globalThis as any).WebSocket = vi.fn().mockImplementation(function (this: any) { this.close = vi.fn() })
    ;(globalThis as any).EventSource = class { close() {} }
    ;(globalThis as any).navigator = { onLine: true }

    const cleanup = attachRealtimeInvalidation('/api/v1/system/realtime', queryClient)
    const socket = (globalThis.WebSocket as any).mock.instances[0]
    const event = JSON.stringify({ id: 'evt-1', type: 'change', doctype: 'Customer', doc_name: 'CUS-1' })
    socket.onmessage({ data: event })
    socket.onmessage({ data: event })

    expect(queryClient.invalidateQueries).toHaveBeenCalledTimes(9)
    expect(notifications).toHaveLength(1)
    cleanup()
  })

  it('forwards resource scopes to the realtime gateway', () => {
    const queryClient = { invalidateQueries: vi.fn() } as any
    const fakeWindow = { setTimeout, clearTimeout, addEventListener() {}, removeEventListener() {} }
    ;(globalThis as any).window = fakeWindow
    ;(globalThis as any).WebSocket = vi.fn().mockImplementation(function (this: any, url: string) { this.url = url; this.close = vi.fn() })
    ;(globalThis as any).navigator = { onLine: true }

    const cleanup = attachRealtimeInvalidation('/api/v1/system/realtime', queryClient, undefined, ['doctype:Customer', 'doctype:Invoice'])
    const socket = (globalThis.WebSocket as any).mock.instances[0]
    expect(socket.url).toContain('scope=doctype%3ACustomer%2Cdoctype%3AInvoice')
    cleanup()
  })

  it('falls back to SSE and schedules reconnects when websocket startup fails', () => {
    const states: Array<{ state: string; detail?: string }> = []
    const queryClient = { invalidateQueries: vi.fn() } as any
    const timers: Array<() => void> = []
    const listeners = new Map<string, Set<(event: Event) => void>>()
    const fakeWindow = {
      setTimeout(handler: () => void) {
        timers.push(handler)
        return timers.length
      },
      clearTimeout() {},
      addEventListener(type: string, handler: (event: Event) => void) {
        const set = listeners.get(type) ?? new Set()
        set.add(handler)
        listeners.set(type, set)
      },
      removeEventListener(type: string, handler: (event: Event) => void) {
        listeners.get(type)?.delete(handler)
      },
      dispatchEvent(event: Event) {
        listeners.get(event.type)?.forEach((handler) => handler(event))
        return true
      },
    }

    const FakeEventSource = vi.fn().mockImplementation(function (this: any) {
      this.onopen = null
      this.onmessage = null
      this.onerror = null
      this.close = vi.fn()
      this.addEventListener = vi.fn()
      this.removeEventListener = vi.fn()
    })

    ;(globalThis as any).window = fakeWindow
    ;(globalThis as any).WebSocket = vi.fn().mockImplementation(() => {
      throw new Error('ws failed')
    })
    ;(globalThis as any).EventSource = FakeEventSource
    ;(globalThis as any).navigator = { onLine: true }

    const cleanup = attachRealtimeInvalidation('/api/v1/system/realtime', queryClient, (state) => {
      states.push(state)
    })

    expect(states[0]).toEqual({ state: 'connecting' })

    const instance = FakeEventSource.mock.instances[0] as any
    instance.onerror?.()
    expect(states.at(-1)).toEqual({ state: 'reconnecting', detail: 'Realtime reconnecting' })
    expect(timers.length).toBeGreaterThan(0)

    cleanup()
  })

  it('resolves tenant-relative WebSocket URLs and keeps SSE alive during fallback', () => {
    const queryClient = { invalidateQueries: vi.fn() } as any
    const states: Array<{ state: string; detail?: string }> = []
    const notifications: any[] = []
    const fakeWindow = {
      location: { href: 'http://localhost:5173/s/demo/workspace', pathname: '/s/demo/workspace' },
      setTimeout,
      clearTimeout,
      addEventListener() {},
      removeEventListener() {},
      dispatchEvent(event: Event) {
        if (event.type === 'undakit:realtime-notification') notifications.push((event as CustomEvent).detail)
        return true
      },
    }
    let socket: any
    let source: any
    ;(globalThis as any).window = fakeWindow
    ;(globalThis as any).WebSocket = vi.fn().mockImplementation(function (this: any, url: string) {
      socket = this
      this.url = url
      this.close = vi.fn(() => this.onclose?.())
    })
    ;(globalThis as any).EventSource = vi.fn().mockImplementation(function (this: any, url: string) {
      source = this
      this.url = url
      this.close = vi.fn()
      this.addEventListener = vi.fn()
      this.removeEventListener = vi.fn()
    })
    ;(globalThis as any).navigator = { onLine: true }

    const cleanup = attachRealtimeInvalidation('/s/demo/api/v1/system/realtime', queryClient, (state) => states.push(state))
    expect(socket.url).toBe('ws://localhost:5173/s/demo/api/v1/system/realtime')

    socket.onerror()
    expect(source.url).toBe('/s/demo/api/v1/system/realtime')
    expect(source.close).not.toHaveBeenCalled()
    source.onopen()
    source.onmessage({ data: JSON.stringify({
      id: 'workflow-1', type: 'change', operation: 'notification', doctype: 'Sale', doc_name: 'SALE-1',
      payload: { title: 'Sale paid', message: 'Your payment was recorded.' },
    }) })
    expect(states.at(-1)).toMatchObject({ state: 'connected' })
    expect(notifications[0]).toMatchObject({
      type: 'notification', title: 'Sale paid', message: 'Your payment was recorded.',
      action: { href: '/s/demo/workspace/Sale' },
    })

    cleanup()
  })

  it('closes the tenant stream and removes listeners when its scope is retired', () => {
    const queryClient = { invalidateQueries: vi.fn() } as any
    const listeners = new Map<string, Set<(event: Event) => void>>()
    let socket: any
    const fakeWindow = {
      location: { href: 'http://localhost/s/acme/workspace', pathname: '/s/acme/workspace' },
      setTimeout: vi.fn(() => 1),
      clearTimeout: vi.fn(),
      addEventListener(type: string, handler: (event: Event) => void) {
        const handlers = listeners.get(type) ?? new Set()
        handlers.add(handler)
        listeners.set(type, handlers)
      },
      removeEventListener(type: string, handler: (event: Event) => void) {
        listeners.get(type)?.delete(handler)
      },
    }

    ;(globalThis as any).window = fakeWindow
    ;(globalThis as any).WebSocket = vi.fn().mockImplementation(function (this: any, url: string) {
      socket = this
      this.url = url
      this.close = vi.fn()
    })
    ;(globalThis as any).EventSource = vi.fn()
    ;(globalThis as any).navigator = { onLine: true }

    const cleanup = attachRealtimeInvalidation('/s/acme/api/v1/system/realtime', queryClient)
    expect(socket.url).toBe('ws://localhost/s/acme/api/v1/system/realtime')
    expect(listeners.get('online')?.size).toBe(1)
    expect(listeners.get('offline')?.size).toBe(1)

    cleanup()

    expect(socket.close).toHaveBeenCalledOnce()
    expect(socket.onclose).toBeNull()
    expect(listeners.get('online')?.size ?? 0).toBe(0)
    expect(listeners.get('offline')?.size ?? 0).toBe(0)
    expect(fakeWindow.setTimeout).not.toHaveBeenCalled()
  })

  it('retries when EventSource closes because its hidden HTTP response cannot establish an auth failure', () => {
    const queryClient = { invalidateQueries: vi.fn() } as any
    const states: Array<{ state: string; detail?: string }> = []
    const timers: Array<() => void> = []
    const fakeWindow = {
      location: { href: 'http://localhost/s/demo/workspace', pathname: '/s/demo/workspace' },
      setTimeout(handler: () => void) { timers.push(handler); return timers.length },
      clearTimeout() {},
      addEventListener() {},
      removeEventListener() {},
    }
    let source: any
    const FakeEventSource: any = vi.fn().mockImplementation(function (this: any) {
      source = this
      this.readyState = 2
      this.close = vi.fn()
      this.addEventListener = vi.fn()
      this.removeEventListener = vi.fn()
    })
    FakeEventSource.CLOSED = 2

    ;(globalThis as any).window = fakeWindow
    ;(globalThis as any).WebSocket = vi.fn().mockImplementation(() => { throw new Error('not available') })
    ;(globalThis as any).EventSource = FakeEventSource
    ;(globalThis as any).navigator = { onLine: true }

    const cleanup = attachRealtimeInvalidation('/s/demo/api/v1/system/realtime', queryClient, (state) => states.push(state))
    source.onerror()
    expect(states.at(-1)).toMatchObject({ state: 'reconnecting', detail: 'Realtime reconnecting' })
    expect(timers).toHaveLength(1)
    cleanup()
  })

  it('handles named Engine SSE events and stops when the server ends authorization', () => {
    const queryClient = { invalidateQueries: vi.fn() } as any
    const states: Array<{ state: string; detail?: string }> = []
    const listeners = new Map<string, EventListener>()
    const timers: Array<() => void> = []
    const fakeWindow = {
      location: { href: 'http://localhost/s/demo/workspace', pathname: '/s/demo/workspace' },
      setTimeout(handler: () => void) { timers.push(handler); return timers.length },
      clearTimeout() {},
      addEventListener() {},
      removeEventListener() {},
    }
    let source: any
    const FakeEventSource: any = vi.fn().mockImplementation(function (this: any) {
      source = this
      this.readyState = 1
      this.close = vi.fn()
      this.addEventListener = vi.fn((type: string, listener: EventListener) => listeners.set(type, listener))
      this.removeEventListener = vi.fn((type: string) => listeners.delete(type))
    })
    FakeEventSource.CLOSED = 2
    ;(globalThis as any).window = fakeWindow
    ;(globalThis as any).WebSocket = vi.fn().mockImplementation(() => { throw new Error('not available') })
    ;(globalThis as any).EventSource = FakeEventSource
    ;(globalThis as any).navigator = { onLine: true }

    const cleanup = attachRealtimeInvalidation('/s/demo/api/v1/system/realtime', queryClient, (state) => states.push(state))
    listeners.get('change')?.({ data: JSON.stringify({ type: 'change', doctype: 'Sale' }) } as MessageEvent)
    expect(queryClient.invalidateQueries).toHaveBeenCalledWith({ queryKey: ['view-data', 'Sale', true] })

    listeners.get('authorization_ended')?.({ data: JSON.stringify({ type: 'authorization_ended' }) } as MessageEvent)
    expect(states.at(-1)).toMatchObject({ state: 'unauthorized' })
    expect(source.close).toHaveBeenCalledOnce()
    expect(timers).toHaveLength(0)
    cleanup()
  })

  it('reports an explicit WebSocket policy rejection as an authentication issue', () => {
    const queryClient = { invalidateQueries: vi.fn() } as any
    const states: Array<{ state: string; detail?: string }> = []
    const fakeWindow = {
      location: { href: 'http://localhost/s/demo/workspace', pathname: '/s/demo/workspace' },
      setTimeout,
      clearTimeout,
      addEventListener() {},
      removeEventListener() {},
    }
    let socket: any
    ;(globalThis as any).window = fakeWindow
    ;(globalThis as any).WebSocket = vi.fn().mockImplementation(function (this: any) {
      socket = this
      this.close = vi.fn()
    })
    ;(globalThis as any).EventSource = vi.fn()
    ;(globalThis as any).navigator = { onLine: true }

    const cleanup = attachRealtimeInvalidation('/s/demo/api/v1/system/realtime', queryClient, (state) => states.push(state))
    socket.onclose({ code: 1008 })
    expect(states.at(-1)).toMatchObject({ state: 'unauthorized' })
    cleanup()
  })
})

describe('invalidating every workspace projection', () => {
  it.each([
    ['a settled "no configured screen" probe', ['configured-screen', '/Sale'], null, false],
    ['a configured screen', ['configured-screen', '/sell'], { spec: {} }, true],
    ['a record list', ['resource', 'Sale'], [], true],
  ])('treats %s', (_name, queryKey, data, invalidated) => {
    const client = new QueryClient()
    client.setQueryData(queryKey, data)
    void invalidateWorkspaceProjections(client)
    expect(client.getQueryCache().find({ queryKey })?.state.isInvalidated).toBe(invalidated)
  })
})

