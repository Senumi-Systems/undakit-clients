import { Lock } from 'lucide-react'
import { useNavigate } from '@tanstack/react-router'
import { Button } from '@/components/ui/button'

/** The till-closed screen after the Z report: the closed counter, the cash left for the next shift, and the way back to open a till. */
export function TillClosed({ counter, cashier, closed, left, onOpen, onSeeZ, onBack }: {
  counter?: string
  cashier?: string
  closed: string
  left: string
  onOpen: () => void
  onSeeZ: () => void
  onBack: () => Promise<unknown>
}) {
  const navigate = useNavigate()
  const backToSales = async () => {
    await onBack()
    void navigate({ to: '/workspace' })
  }
  const ended = cashier ? `${cashier}’s shift ended` : 'The shift ended'
  return (
    <section aria-labelledby="till-closed-title" className="mx-auto flex min-h-[60vh] w-full max-w-[440px] flex-col items-center justify-center gap-4 px-4 py-10 text-center text-ws-ink">
      <span className="grid size-14 place-items-center rounded-full bg-ws-surface-2 text-ws-ink-2" aria-hidden="true"><Lock className="size-6" /></span>
      <h1 id="till-closed-title" className="text-xl font-bold">{`${counter ?? 'This till'} is closed`}</h1>
      <p className="text-sm text-ws-ink-2">{`${ended} at ${closed}. ${left} is in the drawer for the next shift.`}</p>
      <Button className="h-[52px] w-full text-base font-semibold" onClick={onOpen}>Open till</Button>
      <div className="flex gap-10">
        <Button variant="quiet" className="min-h-11" onClick={onSeeZ}>See Z report</Button>
        <Button variant="quiet" className="min-h-11" onClick={() => void backToSales()}>Back to Sales</Button>
      </div>
    </section>
  )
}
