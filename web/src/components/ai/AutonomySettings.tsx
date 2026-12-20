import { Badge } from '@/components/ui/badge'
import type { BadgeTone } from '@/components/ui/primitives'
import { autonomyKinds, autonomyLevels, type AutonomyLevel } from './autonomy-model'

const LEVEL_TONE: Record<AutonomyLevel, BadgeTone> = {
  do_and_report: 'success',
  ask_first: 'warning',
  suggest_only: 'info',
  never: 'danger',
}

/**
 * The owner's autonomy per kind of action, one pill each. Read-only until the Engine stores an
 * autonomy setting: the level shown is the workspace default, not a saved choice.
 */
export function AutonomySettings({ levels = {} }: { levels?: Partial<Record<string, AutonomyLevel>> }) {
  return (
    <section aria-labelledby="autonomy-heading" className="flex flex-col gap-3 rounded-2xl border border-ws-line bg-ws-paper p-5">
      <div className="flex flex-col gap-1">
        <h3 id="autonomy-heading" className="m-0 text-[15px] font-semibold text-ws-ink">Autonomy</h3>
        <p className="m-0 text-[13px] text-ws-ink-3">Owner only. Shown on every plan as a pill.</p>
      </div>
      {/* TODO(design-data): autonomy is saved per workspace. Engine needs a settings endpoint (GET and PUT) for these levels; until then the rows are read-only. */}
      <ul className="m-0 list-none p-0">
        {autonomyKinds.map((kind) => {
          const level = levels[kind.id] ?? kind.defaultLevel
          const label = autonomyLevels.find((option) => option.value === level)?.label
          return (
            <li key={kind.id} className="flex items-center justify-between gap-3 border-t border-ws-line py-2.5 first:border-t-0">
              <span className="text-sm text-ws-ink">{kind.label}</span>
              <Badge tone={LEVEL_TONE[level]} dot={false}>{label}</Badge>
            </li>
          )
        })}
      </ul>
      <p className="m-0 text-xs text-ws-ink-3">
        Do and report: does it and tells you · Ask first: waits for your OK · Suggest only: drafts it for a person · Never: won&apos;t offer.
      </p>
    </section>
  )
}
