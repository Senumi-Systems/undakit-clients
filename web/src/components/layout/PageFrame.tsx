import { createContext, use, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { cn } from '@/lib/utils'

// The settings shell owns a slot in its section header. A page's PageHeader portals its actions there while it is
// mounted inside settings; outside settings the context is absent and the actions render where they always did.
const SettingsHeaderActionsContext = createContext<HTMLElement | null | undefined>(undefined)
SettingsHeaderActionsContext.displayName = 'SettingsHeaderActions'

export const SettingsHeaderActionsProvider = SettingsHeaderActionsContext.Provider

export type PageWidth = 'standard' | 'wide' | 'full'

export function PageFrame({
  className,
  children,
  width = 'standard',
}: {
  className?: string
  children: ReactNode
  width?: PageWidth
}) {
  return (
    <div
      className={cn('undakit-page-frame', width !== 'standard' && `undakit-page-frame--${width}`, className)}
      data-page-width={width}
    >
      {children}
    </div>
  )
}

export function PageHeader({
  eyebrow,
  title,
  description,
  actions,
  className,
}: {
  eyebrow?: string
  title: ReactNode
  description?: ReactNode
  actions?: ReactNode
  className?: string
}) {
  return (
    <header className={cn('undakit-page-header', className)}>
      <div className="min-w-0">
        {eyebrow && <p className="undakit-page-eyebrow">{eyebrow}</p>}
        <h1 className="undakit-page-title">{title}</h1>
        {description && <p className="undakit-page-description">{description}</p>}
      </div>
      {actions && <PageActions actions={actions} />}
    </header>
  )
}

function PageActions({ actions }: Readonly<{ actions: ReactNode }>) {
  const slot = use(SettingsHeaderActionsContext)
  if (slot) return createPortal(actions, slot)
  return <div className="undakit-page-actions">{actions}</div>
}
