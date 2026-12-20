import { cn } from '@/lib/utils'
import { avatarInitials, avatarTint, type AvatarTint } from './avatar-model'

export type AvatarSize = 24 | 32 | 40 | 56
export type Presence = 'online' | 'away' | 'offline'

const sizeClass: Record<AvatarSize, string> = {
  24: 'size-6 text-[9px]',
  32: 'size-8 text-xs',
  40: 'size-10 text-[15px]',
  56: 'size-14 text-[21px]',
}

const dotClass: Record<AvatarSize, string> = { 24: 'size-2', 32: 'size-2', 40: 'size-2.5', 56: 'size-3.5' }

const tintClass: Record<AvatarTint, string> = {
  accent: 'bg-ws-accent text-ws-on-accent',
  info: 'bg-ws-info-tint text-ws-info-ink',
  amber: 'bg-ws-amber-tint text-ws-amber-ink',
  slate: 'bg-ws-slate-tint text-ws-slate',
}

const presenceClass: Record<Presence, string> = {
  online: 'bg-ws-success-ink',
  away: 'bg-ws-line-strong',
  offline: 'bg-ws-line-strong',
}

const presenceLabel: Record<Presence, string> = { online: 'Online', away: 'Away', offline: 'Offline' }

// Decorative by default: put it next to the visible name. Set labelled when it stands alone.
// self: the signed-in person's own avatar is always the accent colour; other people get a name-hashed tint.
export function Avatar({ name, size = 32, presence, labelled = false, self = false, className }: { name: string; size?: AvatarSize; presence?: Presence; labelled?: boolean; self?: boolean; className?: string }) {
  const label = presence ? `${name}, ${presenceLabel[presence]}` : name
  return (
    <span
      role={labelled ? 'img' : undefined}
      aria-label={labelled ? label : undefined}
      aria-hidden={labelled ? undefined : true}
      className={cn('relative grid shrink-0 place-items-center rounded-full font-bold', sizeClass[size], tintClass[self ? 'accent' : avatarTint(name)], className)}
    >
      {avatarInitials(name)}
      {presence && (
        <span aria-hidden="true" className={cn('absolute -right-px -bottom-px rounded-full shadow-[0_0_0_2px_var(--ws-paper)]', dotClass[size], presenceClass[presence])} />
      )}
    </span>
  )
}

// Overlapping 28 px avatars for a group, then "+n" for the rest. The group names are its label.
export function AvatarStack({ names, max = 3, className }: { names: string[]; max?: number; className?: string }) {
  const shown = names.slice(0, max)
  const rest = names.length - shown.length
  return (
    <span role="group" aria-label={names.join(', ')} className={cn('inline-flex items-center', className)}>
      {shown.map((name, index) => (
        <span
          key={`${name}-${index}`}
          aria-hidden="true"
          className={cn('grid size-7 place-items-center rounded-full text-[11px] font-bold shadow-[0_0_0_2px_var(--ws-paper)]', index > 0 && '-ml-1.5', tintClass[avatarTint(name)])}
        >
          {avatarInitials(name)}
        </span>
      ))}
      {rest > 0 && (
        <span aria-hidden="true" className="-ml-1.5 grid size-7 place-items-center rounded-full bg-ws-surface-2 text-[11px] font-bold text-ws-ink shadow-[0_0_0_2px_var(--ws-paper)]">
          +{rest}
        </span>
      )}
    </span>
  )
}
