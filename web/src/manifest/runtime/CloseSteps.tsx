import { cn } from '@/lib/utils'

const STEPS = ['Count cash', 'Check difference', 'Z report'] as const

/** The three close steps as bars: the current step is marked with aria-current and set in ink. */
export function CloseSteps({ current }: { current: 0 | 1 | 2 }) {
  return (
    <ol aria-label="Closing the till" className="m-0 flex list-none gap-2 p-0 text-[13px]">
      {STEPS.map((label, index) => (
        <li key={label} aria-current={index === current ? 'step' : undefined} className="flex flex-1 flex-col gap-1.5">
          <span className={cn('h-1 rounded-full', index <= current ? 'bg-ws-action' : 'bg-ws-line-2')} />
          <span className={cn(index === current ? 'font-bold text-ws-ink' : 'font-medium', index > current && 'text-ws-ink-3')}>{label}</span>
        </li>
      ))}
    </ol>
  )
}
