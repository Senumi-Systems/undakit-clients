import { sitePrefix } from './engine'

const realtimeEvents = ['connected', 'change', 'replay_complete'] as const

/** Subscribe to authenticated Engine changes that can affect the storefront order view. */
export function subscribeToStorefrontOrderChanges(onChange: () => void): () => void {
  const params = new URLSearchParams({ resource: 'Sales Order,Checkout Attempt' })
  const source = new EventSource(`${sitePrefix()}/api/v1/system/realtime?${params}`, { withCredentials: true })
  const handleChange: EventListener = () => onChange()

  for (const eventName of realtimeEvents) source.addEventListener(eventName, handleChange)

  return () => {
    for (const eventName of realtimeEvents) source.removeEventListener(eventName, handleChange)
    source.close()
  }
}
