import { Check, Circle, Clock, Lock } from 'lucide-react'
import { Alert } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Progress } from '@/components/ui/progress'

/**
 * Where an install stands. The page does not yet receive one from the Engine (no module install job
 * exists in the API), so it stays `available`. TODO(design-data): feed this from the install job once it exists.
 */
export type ModuleInstallState =
  | { kind: 'available' }
  | { kind: 'needs-another'; missing: string[] }
  | { kind: 'installing'; steps: string[]; done: number }
  | { kind: 'failed' }
  | { kind: 'installed' }
  | { kind: 'not-owner' }

export interface ModuleInstallHandlers {
  onInstall?: () => void
  onRetry?: () => void
  /** Ask the owner to install. Left out while no request kind fits a module install (TODO(design-data)). */
  onAsk?: () => void
}

/** What the drawer shows while or after installing: progress, failure, the installed note, or who may install. */
export function ModuleInstallStatus({ state, name }: { state: ModuleInstallState; name: string }) {
  if (state.kind === 'installing') {
    return <div className="space-y-3">
      <Progress label={`Installing ${name}`} value={state.done} max={Math.max(1, state.steps.length)} note="People can keep working. New pages appear for everyone when it finishes." />
      <ol className="space-y-1.5 text-sm">
        {state.steps.map((step, index) => {
          const done = index < state.done
          const current = index === state.done
          const Icon = done ? Check : current ? Clock : Circle
          return <li key={step} className={done ? 'flex items-center gap-2 text-ws-success-ink' : current ? 'flex items-center gap-2 font-medium' : 'flex items-center gap-2 text-muted-foreground'}>
            <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>{step}</span>
          </li>
        })}
      </ol>
    </div>
  }
  if (state.kind === 'needs-another') return <p className="rounded-lg bg-muted p-3 text-sm">Installing {name} also installs {state.missing.join(', ')}.</p>
  if (state.kind === 'failed') return <Alert tone="danger" summary="Install didn’t finish." />
  if (state.kind === 'installed') return <Alert tone="success" existing summary={`${name} is installed.`} />
  if (state.kind === 'not-owner') return <p className="flex items-start gap-2 text-sm text-muted-foreground"><Lock className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />Only the owner can install modules.</p>
  return null
}

/** The footer action for the current state. Without a handler the button stays disabled and says why. */
export function ModuleInstallAction({ state, name, handlers }: { state: ModuleInstallState; name: string; handlers: ModuleInstallHandlers }) {
  if (state.kind === 'installing' || state.kind === 'installed') return null
  if (state.kind === 'failed') return <ActionWithReason label="Try again" onClick={handlers.onRetry} />
  if (state.kind === 'not-owner') return <ActionWithReason label="Ask the owner to install it" onClick={handlers.onAsk} reason="Asking the owner is not available for modules yet." />
  const label = state.kind === 'needs-another' ? `Install ${name} and ${state.missing.join(', ')}` : `Install ${name}`
  return <ActionWithReason label={label} onClick={handlers.onInstall} reason="Installing from the store is not available in this workspace yet." />
}

function ActionWithReason({ label, onClick, reason }: { label: string; onClick?: () => void; reason?: string }) {
  const id = reason ? `${label.replace(/\W+/g, '-').toLowerCase()}-reason` : undefined
  return <div className="space-y-2">
    <Button className="w-full touch:min-h-11" onClick={onClick} disabled={!onClick} aria-describedby={id}>{label}</Button>
    {reason && !onClick && <p id={id} className="text-xs text-muted-foreground">{reason}</p>}
  </div>
}
