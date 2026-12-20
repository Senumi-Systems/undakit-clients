import { Link } from '@tanstack/react-router'
import { ChevronLeft } from 'lucide-react'

interface Crumb {
  label: string
  to?: string
}

/**
 * On phones, one back link to the parent page. The full trail is the top bar's breadcrumb
 * on the desktop bar, so the page never draws two breadcrumb landmarks.
 */
export function Breadcrumbs({ items, className }: { items: Crumb[]; className?: string }) {
  const parent = [...items].reverse().find((item) => item.to) ?? { label: 'Home', to: '/workspace' }
  return (
    <div className={className ? `@min-[761px]/app:hidden ${className}` : '@min-[761px]/app:hidden'}>
      <Link
        to={parent.to as string}
        aria-label={`Back to ${parent.label}`}
        className="inline-flex min-h-11 touch:min-h-12 items-center gap-1 text-sm font-semibold text-ws-ink-3 hover:text-ws-ink"
      >
        <ChevronLeft aria-hidden="true" className="h-4 w-4 shrink-0" />
        <span className="max-w-[220px] truncate">{parent.label}</span>
      </Link>
    </div>
  )
}
