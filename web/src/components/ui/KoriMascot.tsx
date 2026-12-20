import { cn } from '@/lib/utils'

export type KoriMood = 'ready' | 'thinking' | 'offline' | 'alert'

const antennaColors: Record<KoriMood, string> = {
  ready: '#E8A64A',
  thinking: '#E8A64A',
  offline: 'var(--muted-foreground)',
  alert: 'var(--destructive)',
}

export function KoriMascot({
  size = 40,
  mood = 'ready',
  className,
}: {
  size?: number
  mood?: KoriMood
  className?: string
}) {
  const eyesClosed = mood === 'offline'
  const alert = mood === 'alert'
  const thinking = mood === 'thinking'

  return (
    <svg aria-hidden="true" className={cn('shrink-0', className)} width={size} height={size} viewBox="0 0 64 64" fill="none" xmlns="http://www.w3.org/2000/svg">
      <path d="M32 16V9" stroke={antennaColors[mood]} strokeWidth="3" strokeLinecap="round" />
      <circle cx="32" cy="6" r="4" fill={antennaColors[mood]} />
      <rect x="8" y="16" width="48" height="40" rx="18" fill="var(--card)" stroke="var(--primary)" strokeWidth="3" />
      {eyesClosed ? (
        <>
          <path d="M20 34h8M36 34h8" stroke="var(--primary)" strokeWidth="3" strokeLinecap="round" />
          <path d="M26 45h12" stroke="var(--primary)" strokeWidth="3" strokeLinecap="round" />
        </>
      ) : alert ? (
        <>
          <circle cx="24" cy="34" r="5" fill="var(--primary)" />
          <circle cx="40" cy="34" r="5" fill="var(--primary)" />
          <circle cx="32" cy="45" r="3.5" stroke="var(--primary)" strokeWidth="2.5" />
        </>
      ) : (
        <>
          <circle cx="24" cy={thinking ? 31 : 34} r="4" fill="var(--primary)" />
          <circle cx="40" cy="34" r={thinking ? 2.5 : 4} fill="var(--primary)" />
          {thinking ? <path d="M26 45h12" stroke="var(--primary)" strokeWidth="3" strokeLinecap="round" /> : <path d="M26 44q6 5 12 0" stroke="var(--primary)" strokeWidth="3" strokeLinecap="round" />}
        </>
      )}
      <circle cx="16" cy="43" r="3" fill="#F4B9A8" />
      <circle cx="48" cy="43" r="3" fill="#F4B9A8" />
    </svg>
  )
}
