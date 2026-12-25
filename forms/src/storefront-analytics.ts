export type StorefrontEventName =
  | 'store_view'
  | 'search_submitted'
  | 'product_view'
  | 'option_selected'
  | 'add_to_bag'
  | 'checkout_started'
  | 'order_submitted'
  | 'payment_prompt_sent'
  | 'payment_verified'
  | 'payment_state_changed'
  | 'request_submitted'

export type StorefrontFlowType = 'store' | 'order' | 'request'
export type StorefrontShape = 'single_product' | 'small_variants' | 'category_driven'

type RuntimeAnalyticsConfig = { posthogProjectKey?: string; posthogApiHost?: string }
type AnalyticsEvent = {
  event: StorefrontEventName
  uuid: string
  distinct_id: string
  timestamp: string
  session_id: string
  properties: Record<string, string | number | boolean>
}

declare global {
  interface Window { __HOJA_ANALYTICS_CONFIG__?: RuntimeAnalyticsConfig }
}

const queueKey = 'hoja.storefront.analytics.queue.v1'
const anonymousIDKey = 'hoja.storefront.analytics.anonymous-id.v1'
const sessionIDKey = 'hoja.storefront.analytics.session-id.v1'
const journeyKey = 'hoja.storefront.analytics.journey.v1'
const eventFlows: Record<StorefrontEventName, StorefrontFlowType> = {
  store_view: 'store',
  search_submitted: 'store',
  product_view: 'order',
  option_selected: 'order',
  add_to_bag: 'order',
  checkout_started: 'order',
  order_submitted: 'order',
  payment_prompt_sent: 'order',
  payment_verified: 'order',
  payment_state_changed: 'order',
  request_submitted: 'request',
}

const uuid = () => {
  if (typeof crypto.randomUUID === 'function') return crypto.randomUUID()
  const bytes = crypto.getRandomValues(new Uint8Array(16))
  bytes[6] = (bytes[6] & 0x0f) | 0x40
  bytes[8] = (bytes[8] & 0x3f) | 0x80
  const hex = [...bytes].map((value) => value.toString(16).padStart(2, '0')).join('')
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`
}
const readID = (storage: Storage, key: string) => {
  try {
    const value = storage.getItem(key)
    if (value && /^[a-zA-Z0-9_-]{16,80}$/.test(value)) return value
    const created = uuid()
    storage.setItem(key, created)
    return created
  } catch { return uuid() }
}

function safeStoreID(): string {
  const tenant = location.pathname.match(/^\/s\/([^/]+)/)?.[1]
  if (tenant && /^[a-zA-Z0-9_-]{1,128}$/.test(tenant)) return tenant
  const shop = location.pathname.match(/^\/shop\/([^/]+)/)?.[1]
  const value = shop || location.hostname
  return value.slice(0, 160).toLowerCase()
}

export function beginStorefrontJourney(flowType: Exclude<StorefrontFlowType, 'store'>): string {
  const id = uuid()
  try { sessionStorage.setItem(`${journeyKey}.${safeStoreID()}.${flowType}`, id) } catch { /* Journey metrics are optional when storage is unavailable. */ }
  return id
}

function deviceClass(): 'mobile' | 'tablet' | 'desktop' {
  if (matchMedia('(max-width: 767px)').matches) return 'mobile'
  if (matchMedia('(max-width: 1023px)').matches) return 'tablet'
  return 'desktop'
}

function readQueue(): AnalyticsEvent[] {
  try {
    const value: unknown = JSON.parse(localStorage.getItem(queueKey) || '[]')
    return Array.isArray(value) ? value.filter(isAnalyticsEvent).slice(-500) : []
  } catch { return [] }
}

function isAnalyticsEvent(value: unknown): value is AnalyticsEvent {
  if (!value || typeof value !== 'object') return false
  const item = value as Partial<AnalyticsEvent>
  return typeof item.uuid === 'string' && typeof item.event === 'string' &&
    Object.hasOwn(eventFlows, item.event) && typeof item.distinct_id === 'string' &&
    typeof item.session_id === 'string' && typeof item.timestamp === 'string' &&
    !!item.properties && typeof item.properties === 'object'
}

function writeQueue(events: AnalyticsEvent[]) {
  try { localStorage.setItem(queueKey, JSON.stringify(events.slice(-500))) } catch { /* Best effort; sending still proceeds below. */ }
}

let flushInFlight: Promise<void> | null = null

/**
 * Emits a strict allowlist of anonymous storefront events to PostHog.
 * No form answers, names, addresses, email, phone numbers, or search text are
 * accepted by this API. Autocapture and session replay are not enabled.
 */
export function trackStorefrontEvent(
  event: StorefrontEventName,
  options: { flowType?: StorefrontFlowType; storeShape: StorefrontShape; journeyID?: string; itemCount?: number; fieldCount?: number; stepCount?: number; outcome?: 'confirmed' | 'pending' | 'timed_out' | 'declined' | 'failed' } ,
): void {
  if (typeof window === 'undefined') return
  const flowType = options.flowType || eventFlows[event]
  const sessionID = readID(sessionStorage, sessionIDKey)
  const journeyStorageKey = `${journeyKey}.${safeStoreID()}.${flowType}`
  const suppliedJourneyID = options.journeyID?.trim()
  const journeyID = suppliedJourneyID && /^[a-zA-Z0-9_-]{16,128}$/.test(suppliedJourneyID)
    ? suppliedJourneyID
    : readID(sessionStorage, journeyStorageKey)
  const properties: AnalyticsEvent['properties'] = {
    store_id: safeStoreID(),
    flow_type: flowType,
    store_shape: options.storeShape,
    device_class: deviceClass(),
    journey_id: journeyID,
  }
  if (Number.isInteger(options.itemCount) && options.itemCount! >= 0) properties.item_count = options.itemCount!
  if (Number.isInteger(options.fieldCount) && options.fieldCount! >= 0) properties.field_count = options.fieldCount!
  if (Number.isInteger(options.stepCount) && options.stepCount! >= 0) properties.step_count = options.stepCount!
  if (options.outcome) properties.outcome = options.outcome
  const record: AnalyticsEvent = {
    event,
    uuid: uuid(),
    distinct_id: readID(localStorage, anonymousIDKey),
    timestamp: new Date().toISOString(),
    session_id: sessionID,
    properties,
  }
  writeQueue([...readQueue(), record])
  void flushStorefrontEvents()
}

export async function flushStorefrontEvents(): Promise<void> {
  if (flushInFlight) return flushInFlight
  const config = window.__HOJA_ANALYTICS_CONFIG__
  const projectKey = config?.posthogProjectKey?.trim()
  const apiHost = config?.posthogApiHost?.trim().replace(/\/+$/, '')
  if (!projectKey || !apiHost || !/^https:\/\//i.test(apiHost)) return
  const queue = readQueue().slice(0, 50)
  if (!queue.length) return
  flushInFlight = (async () => {
    try {
      const requestID = uuid()
      const now = new Date().toISOString()
      const response = await fetch(`${apiHost}/i/v1/analytics/events`, {
        method: 'POST',
        mode: 'cors',
        credentials: 'omit',
        keepalive: true,
        headers: {
          Authorization: `Bearer ${projectKey}`,
          'Content-Type': 'application/json',
          'PostHog-Sdk-Info': 'hoja-storefront/1.0.0',
          'PostHog-Request-Id': requestID,
          'PostHog-Attempt': '1',
          'PostHog-Request-Timestamp': now,
        },
        body: JSON.stringify({
          created_at: now,
          batch: queue.map((event) => ({
            event: event.event,
            uuid: event.uuid,
            distinct_id: event.distinct_id,
            timestamp: event.timestamp,
            session_id: event.session_id,
            options: { process_person_profile: false },
            properties: event.properties,
          })),
        }),
      })
      if (!response.ok) return
      const payload = await response.json().catch(() => null) as { results?: Record<string, { result?: string }> } | null
      if (!payload?.results) return
      const terminal = new Set(Object.entries(payload.results).filter(([, result]) => result.result !== 'retry').map(([id]) => id.toLowerCase()))
      if (terminal.size) writeQueue(readQueue().filter((event) => !terminal.has(event.uuid.toLowerCase())))
    } catch { /* Keep queued events for the next online transition or page visit. */ }
  })().finally(() => { flushInFlight = null })
  return flushInFlight
}

if (typeof window !== 'undefined') window.addEventListener('online', () => { void flushStorefrontEvents() })

