import { useState } from 'react'
import { Alert } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { api } from '@/lib/api/client'
import { useConnectionStatus, type ConnectionStatus } from '@/lib/connection-state'

/**
 * Thin banner under the top bar while offline, and a short confirmation when the connection returns.
 * Studio has no offline write queue: a failed save shows its own inline error, nothing is held for later.
 */
export function ConnectionBanner() {
  const status = useConnectionStatus()
  const [checking, setChecking] = useState(false)
  // One cheap request; a success moves the connection state back online through the API client.
  const tryNow = async () => {
    setChecking(true)
    try {
      await api.get('/api/v1/ping')
    } catch {
      // The API client already counted the failure; the banner stays up.
    } finally {
      setChecking(false)
    }
  }
  // TODO(design-data): offline queue — waiting count, last synced, Waiting/Sent marks (design: "N sales are waiting… Last synced 11:20").
  return <ConnectionBannerView status={status} checking={checking} onTryNow={tryNow} />
}

/** Pure view: renders nothing while online. */
export function ConnectionBannerView({ status, checking = false, onTryNow }: {
  status: ConnectionStatus
  checking?: boolean
  onTryNow?: () => void
}) {
  if (status === 'online') return null
  if (status === 'back') {
    return <Alert tone="success" existing summary="You’re back online." className="rounded-none border-0" />
  }
  return (
    <Alert
      tone="warning"
      existing
      summary="You’re offline."
      next="Changes can’t be saved until you’re back."
      action={
        <Button type="button" variant="outline" size="sm" aria-busy={checking} disabled={checking} onClick={onTryNow}>
          {checking ? 'Trying…' : 'Try now'}
        </Button>
      }
      className="rounded-none border-0"
    />
  )
}
