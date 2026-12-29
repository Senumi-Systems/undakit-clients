// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { subscribeToStorefrontOrderChanges } from './storefront-realtime'

class FakeEventSource {
  static latest: FakeEventSource | undefined
  readonly listeners = new Map<string, Set<EventListener>>()
  closed = false

  constructor(readonly url: string, readonly options?: EventSourceInit) {
    FakeEventSource.latest = this
  }

  addEventListener(type: string, listener: EventListenerOrEventListenerObject) {
    const callback = typeof listener === 'function' ? listener : (event: Event) => listener.handleEvent(event)
    const listeners = this.listeners.get(type) || new Set<EventListener>()
    listeners.add(callback)
    this.listeners.set(type, listeners)
  }

  removeEventListener(type: string, listener: EventListenerOrEventListenerObject) {
    const callback = typeof listener === 'function' ? listener : (event: Event) => listener.handleEvent(event)
    this.listeners.get(type)?.delete(callback)
  }

  close() { this.closed = true }

  emit(type: string) {
    for (const listener of this.listeners.get(type) || []) listener(new Event(type))
  }
}

afterEach(() => {
  vi.unstubAllGlobals()
  FakeEventSource.latest = undefined
  window.history.replaceState({}, '', '/')
})

describe('storefront realtime subscription', () => {
  it('uses the tenant-scoped Engine stream and refreshes on relevant changes and reconnects', () => {
    vi.stubGlobal('EventSource', FakeEventSource)
    window.history.replaceState({}, '', '/s/store-1/workspace/storefront')
    const onChange = vi.fn()

    const unsubscribe = subscribeToStorefrontOrderChanges(onChange)
    const source = FakeEventSource.latest!

    expect(source.url).toBe('/s/store-1/api/v1/system/realtime?resource=Sales+Order%2CCheckout+Attempt')
    expect(source.options).toEqual({ withCredentials: true })
    source.emit('connected')
    source.emit('change')
    source.emit('replay_complete')
    expect(onChange).toHaveBeenCalledTimes(3)

    unsubscribe()
    expect(source.closed).toBe(true)
    expect(source.listeners.get('change')?.size).toBe(0)
  })
})
