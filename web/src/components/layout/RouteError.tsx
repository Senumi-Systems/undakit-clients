import { useState } from 'react'
import { useRouter, type ErrorComponentProps } from '@tanstack/react-router'
import { TriangleAlert } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { EmptyState } from '@/components/ui/empty-state'
import { formatErrorTime, makeErrorCode } from '@/lib/error-code'

/** Page-level failure: plain words, a code to quote, a retry and a way out. Field-level save errors stay inline. */
export function RouteError({ reset }: ErrorComponentProps) {
  const router = useRouter()
  const [code] = useState(() => `${makeErrorCode()} · ${formatErrorTime(new Date())}`)
  return (
    <div className="mx-auto flex max-w-lg flex-col items-center gap-4 px-4 py-16 text-center" role="alert">
      <EmptyState
        framed={false}
        icon={<span className="grid size-12 place-items-center rounded-ws-card bg-ws-surface-2 text-ws-amber-ink"><TriangleAlert className="size-6" aria-hidden="true" /></span>}
        title="This page didn’t load"
        // TODO(design-data): design says "WhatsApp us with this code"; needs a support contact setting (undakit-ui #206). Until then the copy asks for the code.
        text="Something went wrong on our side, not yours. Your data is safe. Try again, and if it keeps happening, quote this code to support."
      >
        <code className="rounded-md bg-ws-surface-2 px-2 py-1 font-mono text-xs text-ws-ink-2">{code}</code>
        <div className="flex flex-wrap justify-center gap-2">
          <Button onClick={() => { reset(); void router.invalidate() }}>Try again</Button>
          <Button variant="outline" onClick={() => { void router.navigate({ to: '/workspace' }) }}>Go to workspace</Button>
        </div>
      </EmptyState>
    </div>
  )
}
